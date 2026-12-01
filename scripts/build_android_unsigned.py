#!/usr/bin/env python3
"""Offline Android source build for F-Droid. Requires JDK 17+, SDK 36, ZXing source.

No signing keys, Maven downloads, Gradle, Node or Windows companion are used.
"""
import argparse
import hashlib
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parent.parent
ZIP_TIME = (1980, 1, 1, 0, 0, 0)


def run(*args):
    subprocess.run([str(arg) for arg in args], check=True)


def archive(path, entries, stored=()):
    with zipfile.ZipFile(path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as target:
        for name, data in sorted(entries.items()):
            item = zipfile.ZipInfo(name, ZIP_TIME)
            item.compress_type = zipfile.ZIP_STORED if name in stored else zipfile.ZIP_DEFLATED
            item.external_attr = 0o100644 << 16
            item.create_system = 3
            target.writestr(item, data, compresslevel=9)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sdk", type=Path, required=True)
    parser.add_argument("--build-tools", type=Path)
    parser.add_argument("--android-jar", type=Path)
    parser.add_argument("--java-home", type=Path, default=os.environ.get("JAVA_HOME"))
    parser.add_argument("--zxing-source", type=Path, required=True, help="ZXing checkout at f0f1a94439db0300ff0c4618f4e0a41aa630aeac")
    parser.add_argument("--output", type=Path, default=ROOT / "runtime/android/Heimdall-unsigned.apk")
    args = parser.parse_args()
    tools = args.build_tools or args.sdk / "build-tools/36.0.0"
    android = args.android_jar or args.sdk / "platforms/android-36/android.jar"
    suffix = ".exe" if os.name == "nt" else ""
    def java_tool(name):
        return args.java_home / "bin" / (name + suffix) if args.java_home else name
    source = ROOT / "src/Heimdall.Android"
    decoder = args.zxing_source / "core/src/main/java"
    if not (decoder / "com/google/zxing/MultiFormatReader.java").is_file():
        parser.error("--zxing-source must point to a complete ZXing checkout")
    if not android.is_file() or not (tools / ("aapt2" + suffix)).is_file():
        parser.error("SDK platform 36 and build tools 36.0.0 are required")
    args.output = args.output.resolve()
    args.output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="heimdall-source-", dir=args.output.parent) as directory:
        work = Path(directory)
        generated, classes, dex = (work / name for name in ("generated", "classes", "dex"))
        for folder in (generated, classes, dex):
            folder.mkdir()
        resources, unsigned = work / "resources.zip", work / "resources.apk"
        run(tools / ("aapt2" + suffix), "compile", "--dir", source / "res", "-o", resources)
        run(tools / ("aapt2" + suffix), "link", "--manifest", source / "AndroidManifest.xml", "-I", android,
            "--java", generated, "-o", unsigned, resources)
        inputs = sorted(path for folder in (source / "java", generated, decoder)
                        for path in folder.rglob("*.java") if path.name != "module-info.java")
        # javac response file avoids Windows command-line length limits.
        response = work / "sources.txt"
        response.write_text("\n".join('"' + path.resolve().as_posix() + '"' for path in inputs), encoding="utf-8")
        run(java_tool("javac"), "--release", "8", "-encoding", "UTF-8", "-classpath", android,
            "-d", classes, "@" + str(response))
        jar = work / "classes.jar"
        archive(jar, {path.relative_to(classes).as_posix(): path.read_bytes() for path in classes.rglob("*.class")})
        run(java_tool("java"), "-cp", tools / "lib/d8.jar", "com.android.tools.r8.D8", "--release",
            "--lib", android, "--min-api", "28", "--output", dex, jar)
        with zipfile.ZipFile(unsigned) as resources_zip:
            entries = {item.filename: resources_zip.read(item) for item in resources_zip.infolist()}
            stored = {item.filename for item in resources_zip.infolist() if item.compress_type == zipfile.ZIP_STORED}
        entries["classes.dex"] = (dex / "classes.dex").read_bytes()
        entries["assets/ZXing-LICENSE.txt"] = (ROOT / "packaging/licenses/ZXing.txt").read_bytes()
        normalized = work / "normalized.apk"
        archive(normalized, entries, stored)
        aligned = work / "aligned.apk"
        run(tools / ("zipalign" + suffix), "-f", "4", normalized, aligned)
        shutil.copyfile(aligned, args.output)
    print(f"Unsigned APK: {args.output}\nSHA256: {hashlib.sha256(args.output.read_bytes()).hexdigest()}")


if __name__ == "__main__":
    main()

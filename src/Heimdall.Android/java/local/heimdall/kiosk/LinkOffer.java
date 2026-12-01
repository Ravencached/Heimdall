package local.heimdall.kiosk;

import java.net.URI;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Strict, versioned linking payload. It authorizes no network request by itself. */
public final class LinkOffer {
    private static final Pattern FRAGMENT = Pattern.compile("heimdall=1&code=([0-9]{10})&expires=([0-9]{10})&scope=(read|control)");
    public final String origin, fragment, scope;
    public final long expires;
    private LinkOffer(String origin, String fragment, String scope, long expires) {
        this.origin=origin; this.fragment=fragment; this.scope=scope; this.expires=expires;
    }
    public static LinkOffer parse(String text, long now) throws Exception {
        if (text == null || text.length() > 512) throw new IllegalArgumentException();
        URI uri = new URI(text);
        if (!"https".equals(uri.getScheme()) || uri.getHost() == null || uri.getRawUserInfo() != null
            || uri.getRawQuery() != null || !"/".equals(uri.getRawPath()) || uri.getPort() == 0 || uri.getPort() > 65535
            || uri.getRawFragment() == null) throw new IllegalArgumentException();
        Matcher match = FRAGMENT.matcher(uri.getRawFragment());
        if (!match.matches()) throw new IllegalArgumentException();
        long expires = Long.parseLong(match.group(2)) * 1000L;
        if (expires <= now || expires > now + 11L * 60 * 1000) throw new IllegalArgumentException();
        String origin = new URI("https", null, uri.getHost(), uri.getPort(), null, null, null).toASCIIString();
        return new LinkOffer(origin, uri.getRawFragment(), match.group(3), expires);
    }
}

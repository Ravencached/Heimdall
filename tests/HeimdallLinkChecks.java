import local.heimdall.kiosk.LinkOffer;
import com.google.zxing.*;
import com.google.zxing.common.HybridBinarizer;
import javax.imageio.ImageIO;
import java.io.File;
import java.awt.image.BufferedImage;

public final class HeimdallLinkChecks {
    public static void main(String[] args) throws Exception {
        BufferedImage image=ImageIO.read(new File(args[0]));
        int w=image.getWidth(),h=image.getHeight();
        String text=new MultiFormatReader().decode(new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(w,h,image.getRGB(0,0,w,h,null,0,w))))).getText();
        long now=System.currentTimeMillis();
        LinkOffer good=LinkOffer.parse(text,now);
        if(!good.scope.equals("read") || !good.origin.equals("https://127.0.0.1:18443"))throw new Exception("Unexpected decoded link");
        String base="https://127.0.0.1:18443/#heimdall=1&code=0123456789&expires="+(now/1000+600)+"&scope=read";
        for(String bad:new String[]{base.replace("https:","http:"),base.replace("127.0.0.1","user@127.0.0.1"),base.replace("/#","/other#"),base.replace("/#","/?secret=x#"),base.replace("scope=read","scope=admin"),base+"&extra=1",base.replace("heimdall=1","heimdall=2"),base.replace("0123456789","123"),base.replace(":18443",":0"),base.replace("expires="+(now/1000+600),"expires="+(now/1000-1)),base.replace("expires="+(now/1000+600),"expires="+(now/1000+99999)),base+"#second"}) {
            boolean rejected=false;try{LinkOffer.parse(bad,now);}catch(Exception expected){rejected=true;}
            if(!rejected)throw new Exception("Invalid linking payload accepted");
        }
        LinkOffer.parse(base.replace("scope=read","scope=control"),now);
        System.out.println("PNG QR round trip and native HTTPS/origin/path/credential/version/scope/expiry validation passed.");
    }
}

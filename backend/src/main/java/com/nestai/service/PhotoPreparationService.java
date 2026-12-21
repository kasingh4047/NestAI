package com.nestai.service;

import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;

import javax.imageio.ImageIO;

import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import com.nestai.exception.ApiException;

/**
 * Validates an uploaded room photo by its content (JPEG/JFIF or PNG signature, not its name),
 * then re-encodes it as a PNG no larger than 1536 px on its longest side. Re-encoding also drops
 * all metadata (EXIF, including GPS location) before the photo leaves the server.
 */
@Service
public class PhotoPreparationService {

    static final int MAX_SIDE = 1536;
    private static final long MAX_BYTES = 10L * 1024 * 1024;

    public byte[] prepare(MultipartFile photo) {
        if (photo == null || photo.isEmpty()) {
            throw ApiException.badRequest("Please upload a room photograph.");
        }
        if (photo.getSize() > MAX_BYTES) {
            throw ApiException.badRequest("Photos must be 10 MB or smaller.");
        }
        try {
            byte[] bytes = photo.getBytes();
            if (!isJpeg(bytes) && !isPng(bytes)) {
                throw ApiException.badRequest("Only JPG, JPEG, JFIF or PNG photos are supported.");
            }
            BufferedImage source = ImageIO.read(new ByteArrayInputStream(bytes));
            if (source == null) {
                throw ApiException.badRequest("This photo could not be read. Try saving it again as JPG or PNG.");
            }
            return toPng(scale(source));
        } catch (IOException e) {
            throw ApiException.badRequest("This photo could not be read. Try saving it again as JPG or PNG.");
        }
    }

    static boolean isJpeg(byte[] b) {
        return b.length > 3 && (b[0] & 0xff) == 0xff && (b[1] & 0xff) == 0xd8 && (b[2] & 0xff) == 0xff;
    }

    static boolean isPng(byte[] b) {
        return b.length > 4 && (b[0] & 0xff) == 0x89 && b[1] == 'P' && b[2] == 'N' && b[3] == 'G';
    }

    private static BufferedImage scale(BufferedImage src) {
        int w = src.getWidth();
        int h = src.getHeight();
        double ratio = Math.min(1.0, (double) MAX_SIDE / Math.max(w, h));
        int nw = Math.max(1, (int) Math.round(w * ratio));
        int nh = Math.max(1, (int) Math.round(h * ratio));
        BufferedImage out = new BufferedImage(nw, nh, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = out.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
        g.setRenderingHint(RenderingHints.KEY_RENDERING, RenderingHints.VALUE_RENDER_QUALITY);
        g.drawImage(src, 0, 0, nw, nh, null);
        g.dispose();
        return out;
    }

    private static byte[] toPng(BufferedImage image) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(image, "png", out);
        return out.toByteArray();
    }
}

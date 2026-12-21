package com.nestai.service;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.UUID;
import java.util.regex.Pattern;

import org.springframework.stereotype.Service;

import com.nestai.config.AiProperties;
import com.nestai.exception.ApiException;

/**
 * Local file storage for generated design images, behind a small interface so it can be swapped
 * for cloud storage later. File names are random UUIDs; requests for any other name are rejected,
 * which prevents path traversal.
 */
@Service
public class ImageStorageService {

    private static final Pattern SAFE_NAME = Pattern.compile("[0-9a-f\\-]{36}\\.jpeg");

    private final Path designDir;

    public ImageStorageService(AiProperties props) {
        this.designDir = props.storageDir().resolve("design-images").toAbsolutePath().normalize();
        try {
            Files.createDirectories(designDir);
        } catch (IOException e) {
            throw new UncheckedIOException("Cannot create image storage at " + designDir, e);
        }
    }

    /** Saves a JPEG and returns its file name. */
    public String saveJpeg(byte[] bytes) {
        String name = UUID.randomUUID() + ".jpeg";
        try {
            Files.write(designDir.resolve(name), bytes);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        return name;
    }

    /** Removes a stored image (used for expired partial previews). Missing files are ignored. */
    public void delete(String fileName) {
        if (!SAFE_NAME.matcher(fileName).matches()) {
            return;
        }
        try {
            Files.deleteIfExists(designDir.resolve(fileName));
        } catch (IOException ignored) {
            // best effort
        }
    }

    public Path resolve(String fileName) {
        if (!SAFE_NAME.matcher(fileName).matches()) {
            throw ApiException.notFound("Image not found.");
        }
        Path path = designDir.resolve(fileName).normalize();
        if (!path.startsWith(designDir) || !Files.isRegularFile(path)) {
            throw ApiException.notFound("Image not found.");
        }
        return path;
    }
}

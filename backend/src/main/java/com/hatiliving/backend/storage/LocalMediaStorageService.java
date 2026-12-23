package com.hatiliving.backend.storage;

import com.hatiliving.backend.config.ApiException;
import com.hatiliving.backend.config.AppProperties;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;

@Service
@ConditionalOnProperty(name = "app.storage.mode", havingValue = "local", matchIfMissing = true)
public class LocalMediaStorageService implements MediaStorageService {
    private final Path root;

    public LocalMediaStorageService(AppProperties props) {
        this.root = Path.of(props.getStorage().getLocalDir()).toAbsolutePath().normalize();
        try {
            Files.createDirectories(this.root);
        } catch (IOException e) {
            throw new IllegalStateException("Cannot initialize local media storage at " + this.root, e);
        }
    }

    private Path resolveSafe(String storagePath) {
        Path p = root.resolve(storagePath).normalize();
        if (!p.startsWith(root)) {
            throw ApiException.badRequest("invalid_path", "Đường dẫn tệp không hợp lệ.");
        }
        return p;
    }

    @Override
    public void put(String storagePath, byte[] bytes, String mimeType) {
        try {
            Path target = resolveSafe(storagePath);
            Files.createDirectories(target.getParent());
            Files.write(target, bytes);
        } catch (IOException e) {
            throw new IllegalStateException("Failed to write media " + storagePath, e);
        }
    }

    @Override
    public InputStream get(String storagePath) {
        try {
            Path target = resolveSafe(storagePath);
            if (!Files.exists(target)) {
                throw ApiException.notFound("media_not_found", "Không tìm thấy tệp media.");
            }
            return Files.newInputStream(target);
        } catch (IOException e) {
            throw ApiException.notFound("media_not_found", "Không thể đọc tệp media.");
        }
    }

    @Override
    public void delete(String storagePath) {
        try {
            Path target = resolveSafe(storagePath);
            Files.deleteIfExists(target);
        } catch (IOException ignored) {
        }
    }
}

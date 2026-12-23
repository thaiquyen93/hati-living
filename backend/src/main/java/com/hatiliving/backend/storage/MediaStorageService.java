package com.hatiliving.backend.storage;

import java.io.InputStream;

public interface MediaStorageService {
    void put(String storagePath, byte[] bytes, String mimeType);
    InputStream get(String storagePath);
    void delete(String storagePath);
}

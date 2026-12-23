package com.hatiliving.backend.storage;

import com.hatiliving.backend.config.ApiException;
import com.hatiliving.backend.config.AppProperties;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Service;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.S3Configuration;
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest;
import software.amazon.awssdk.services.s3.model.GetObjectRequest;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;

import java.io.InputStream;
import java.net.URI;

@Service
@ConditionalOnProperty(name = "app.storage.mode", havingValue = "s3")
public class S3MediaStorageService implements MediaStorageService {
    private final S3Client s3;
    private final String bucket;

    public S3MediaStorageService(AppProperties props) {
        AppProperties.Storage.S3 cfg = props.getStorage().getS3();
        this.bucket = cfg.getBucket();
        var builder = S3Client.builder()
                .region(Region.of(cfg.getRegion()))
                .credentialsProvider(StaticCredentialsProvider.create(
                        AwsBasicCredentials.create(cfg.getAccessKey(), cfg.getSecretKey())
                ))
                .serviceConfiguration(S3Configuration.builder()
                        .pathStyleAccessEnabled(cfg.isForcePathStyle())
                        .build());
        if (cfg.getEndpoint() != null && !cfg.getEndpoint().isBlank()) {
            builder.endpointOverride(URI.create(cfg.getEndpoint()));
        }
        this.s3 = builder.build();
    }

    @Override
    public void put(String storagePath, byte[] bytes, String mimeType) {
        s3.putObject(
                PutObjectRequest.builder()
                        .bucket(bucket)
                        .key(storagePath)
                        .contentType(mimeType)
                        .build(),
                RequestBody.fromBytes(bytes)
        );
    }

    @Override
    public InputStream get(String storagePath) {
        try {
            return s3.getObject(GetObjectRequest.builder().bucket(bucket).key(storagePath).build());
        } catch (Exception e) {
            throw ApiException.notFound("media_not_found", "Không tìm thấy tệp media trên kho lưu trữ.");
        }
    }

    @Override
    public void delete(String storagePath) {
        try {
            s3.deleteObject(DeleteObjectRequest.builder().bucket(bucket).key(storagePath).build());
        } catch (Exception ignored) {
        }
    }
}

package com.hatiliving.backend.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;

@Component
@ConfigurationProperties(prefix = "app")
public class AppProperties {

    private Jwt jwt = new Jwt();
    private Cors cors = new Cors();
    private String appOrigin = "http://127.0.0.1:3000";
    private Bootstrap bootstrap = new Bootstrap();
    private Storage storage = new Storage();
    private Telegram telegram = new Telegram();

    public static class Jwt {
        private String secret;
        private String cookieName = "hati_session";
        private long expirationSeconds = 43200;
        private boolean secureCookie = false;

        public String getSecret() { return secret; }
        public void setSecret(String secret) { this.secret = secret; }
        public String getCookieName() { return cookieName; }
        public void setCookieName(String cookieName) { this.cookieName = cookieName; }
        public long getExpirationSeconds() { return expirationSeconds; }
        public void setExpirationSeconds(long expirationSeconds) { this.expirationSeconds = expirationSeconds; }
        public boolean isSecureCookie() { return secureCookie; }
        public void setSecureCookie(boolean secureCookie) { this.secureCookie = secureCookie; }
    }

    public static class Cors {
        private List<String> allowedOrigins = new ArrayList<>();
        public List<String> getAllowedOrigins() { return allowedOrigins; }
        public void setAllowedOrigins(List<String> allowedOrigins) { this.allowedOrigins = allowedOrigins; }
    }

    public static class Bootstrap {
        private String adminEmail = "";
        private String adminPassword = "";
        private String adminName = "Quản trị viên HATI";

        public String getAdminEmail() { return adminEmail; }
        public void setAdminEmail(String adminEmail) { this.adminEmail = adminEmail; }
        public String getAdminPassword() { return adminPassword; }
        public void setAdminPassword(String adminPassword) { this.adminPassword = adminPassword; }
        public String getAdminName() { return adminName; }
        public void setAdminName(String adminName) { this.adminName = adminName; }
    }

    public static class Storage {
        private String mode = "local";
        private String localDir = "./data/media";
        private S3 s3 = new S3();

        public String getMode() { return mode; }
        public void setMode(String mode) { this.mode = mode; }
        public String getLocalDir() { return localDir; }
        public void setLocalDir(String localDir) { this.localDir = localDir; }
        public S3 getS3() { return s3; }
        public void setS3(S3 s3) { this.s3 = s3; }

        public static class S3 {
            private String endpoint = "";
            private String region = "ap-southeast-1";
            private String bucket = "hati-media";
            private String accessKey = "";
            private String secretKey = "";
            private boolean forcePathStyle = true;

            public String getEndpoint() { return endpoint; }
            public void setEndpoint(String endpoint) { this.endpoint = endpoint; }
            public String getRegion() { return region; }
            public void setRegion(String region) { this.region = region; }
            public String getBucket() { return bucket; }
            public void setBucket(String bucket) { this.bucket = bucket; }
            public String getAccessKey() { return accessKey; }
            public void setAccessKey(String accessKey) { this.accessKey = accessKey; }
            public String getSecretKey() { return secretKey; }
            public void setSecretKey(String secretKey) { this.secretKey = secretKey; }
            public boolean isForcePathStyle() { return forcePathStyle; }
            public void setForcePathStyle(boolean forcePathStyle) { this.forcePathStyle = forcePathStyle; }
        }
    }

    public static class Telegram {
        private boolean enabled = false;
        private String botToken = "";
        private String chatId = "";
        private String alertChatId = "";
        private String webhookSecret = "";
        private long workerPollMs = 10000;
        private String inboundMode = "auto";
        private long inboundPollMs = 2500;

        public boolean isEnabled() { return enabled; }
        public void setEnabled(boolean enabled) { this.enabled = enabled; }
        public String getBotToken() { return botToken; }
        public void setBotToken(String botToken) { this.botToken = botToken; }
        public String getChatId() { return chatId; }
        public void setChatId(String chatId) { this.chatId = chatId; }
        public String getAlertChatId() { return alertChatId; }
        public void setAlertChatId(String alertChatId) { this.alertChatId = alertChatId; }
        public String getWebhookSecret() { return webhookSecret; }
        public void setWebhookSecret(String webhookSecret) { this.webhookSecret = webhookSecret; }
        public long getWorkerPollMs() { return workerPollMs; }
        public void setWorkerPollMs(long workerPollMs) { this.workerPollMs = workerPollMs; }
        public String getInboundMode() { return inboundMode; }
        public void setInboundMode(String inboundMode) { this.inboundMode = inboundMode; }
        public long getInboundPollMs() { return inboundPollMs; }
        public void setInboundPollMs(long inboundPollMs) { this.inboundPollMs = inboundPollMs; }
    }

    public Jwt getJwt() { return jwt; }
    public void setJwt(Jwt jwt) { this.jwt = jwt; }
    public Cors getCors() { return cors; }
    public void setCors(Cors cors) { this.cors = cors; }
    public String getAppOrigin() { return appOrigin; }
    public void setAppOrigin(String appOrigin) { this.appOrigin = appOrigin; }
    public Bootstrap getBootstrap() { return bootstrap; }
    public void setBootstrap(Bootstrap bootstrap) { this.bootstrap = bootstrap; }
    public Storage getStorage() { return storage; }
    public void setStorage(Storage storage) { this.storage = storage; }
    public Telegram getTelegram() { return telegram; }
    public void setTelegram(Telegram telegram) { this.telegram = telegram; }
}

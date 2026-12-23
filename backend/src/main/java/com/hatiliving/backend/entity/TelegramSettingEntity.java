package com.hatiliving.backend.entity;

import jakarta.persistence.*;
import java.time.OffsetDateTime;
import java.util.UUID;

@Entity
@Table(name = "telegram_settings", schema = "hati_ops")
public class TelegramSettingEntity {
    @Id
    @Column(name = "setting_key")
    private String key = "deposit_group";

    @Column(name = "chat_id")
    private String chatId;

    @Column(nullable = false, length = 16)
    private String state = "off";

    @Column(name = "updated_by")
    private UUID updatedBy;

    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime updatedAt;

    @Column(name = "verified_by")
    private UUID verifiedBy;

    @Column(name = "verified_at")
    private OffsetDateTime verifiedAt;

    @Column(name = "last_update_id")
    private Long lastUpdateId;

    @Column(name = "templates_json", columnDefinition = "text")
    private String templatesJson;

    @PrePersist
    @PreUpdate
    void touch() {
        updatedAt = OffsetDateTime.now();
    }

    public String getKey() { return key; }
    public String getChatId() { return chatId; }
    public void setChatId(String chatId) { this.chatId = chatId; }
    public String getState() { return state; }
    public void setState(String state) { this.state = state; }
    public UUID getUpdatedBy() { return updatedBy; }
    public void setUpdatedBy(UUID updatedBy) { this.updatedBy = updatedBy; }
    public OffsetDateTime getUpdatedAt() { return updatedAt; }
    public UUID getVerifiedBy() { return verifiedBy; }
    public void setVerifiedBy(UUID verifiedBy) { this.verifiedBy = verifiedBy; }
    public OffsetDateTime getVerifiedAt() { return verifiedAt; }
    public void setVerifiedAt(OffsetDateTime verifiedAt) { this.verifiedAt = verifiedAt; }
    public Long getLastUpdateId() { return lastUpdateId; }
    public void setLastUpdateId(Long lastUpdateId) { this.lastUpdateId = lastUpdateId; }
    public String getTemplatesJson() { return templatesJson; }
    public void setTemplatesJson(String templatesJson) { this.templatesJson = templatesJson; }
}

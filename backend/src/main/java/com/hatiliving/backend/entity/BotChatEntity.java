package com.hatiliving.backend.entity;

import jakarta.persistence.*;
import java.time.OffsetDateTime;

@Entity
@Table(name = "bot_chats", schema = "hati_ops")
public class BotChatEntity {
    @Id
    @Column(name = "chat_id")
    private String chatId;

    @Column(nullable = false)
    private String title = "";

    @Column(name = "chat_type", nullable = false)
    private String chatType = "group";

    @Column(name = "bot_status", nullable = false)
    private String botStatus = "member";

    @Column(name = "migrated_to_id")
    private String migratedToId;

    @Column(name = "last_seen", nullable = false)
    private OffsetDateTime lastSeen;

    @PrePersist
    @PreUpdate
    void touch() {
        lastSeen = OffsetDateTime.now();
    }

    public String getChatId() { return chatId; }
    public void setChatId(String chatId) { this.chatId = chatId; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public String getChatType() { return chatType; }
    public void setChatType(String chatType) { this.chatType = chatType; }
    public String getBotStatus() { return botStatus; }
    public void setBotStatus(String botStatus) { this.botStatus = botStatus; }
    public String getMigratedToId() { return migratedToId; }
    public void setMigratedToId(String migratedToId) { this.migratedToId = migratedToId; }
    public OffsetDateTime getLastSeen() { return lastSeen; }
}

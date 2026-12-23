package com.hatiliving.backend.entity;

import jakarta.persistence.*;
import java.io.Serializable;
import java.time.OffsetDateTime;
import java.util.Objects;
import java.util.UUID;

@Entity
@Table(name = "news_acks", schema = "hati")
@IdClass(NewsAckEntity.AckKey.class)
public class NewsAckEntity {
    @Id
    @Column(name = "post_id")
    private UUID postId;

    @Id
    @Column(name = "user_id")
    private UUID userId;

    @Id
    @Column(name = "is_popup")
    private boolean popup;

    @Column(name = "acked_at", nullable = false)
    private OffsetDateTime ackedAt;

    @PrePersist
    void prePersist() {
        if (ackedAt == null) ackedAt = OffsetDateTime.now();
    }

    public static class AckKey implements Serializable {
        private UUID postId;
        private UUID userId;
        private boolean popup;

        public AckKey() {}
        public AckKey(UUID postId, UUID userId, boolean popup) {
            this.postId = postId; this.userId = userId; this.popup = popup;
        }
        @Override
        public boolean equals(Object o) {
            if (this == o) return true;
            if (!(o instanceof AckKey k)) return false;
            return popup == k.popup && Objects.equals(postId, k.postId) && Objects.equals(userId, k.userId);
        }
        @Override
        public int hashCode() { return Objects.hash(postId, userId, popup); }
    }

    public UUID getPostId() { return postId; }
    public void setPostId(UUID postId) { this.postId = postId; }
    public UUID getUserId() { return userId; }
    public void setUserId(UUID userId) { this.userId = userId; }
    public boolean isPopup() { return popup; }
    public void setPopup(boolean popup) { this.popup = popup; }
    public OffsetDateTime getAckedAt() { return ackedAt; }
}

package com.hatiliving.backend.entity;

import jakarta.persistence.*;
import java.time.OffsetDateTime;
import java.util.UUID;

@Entity
@Table(name = "account_locks", schema = "hati")
public class AccountLockEntity {
    @Id
    @Column(name = "user_id")
    private UUID userId;

    @Column(name = "locked_by")
    private UUID lockedBy;

    @Column(name = "locked_at", nullable = false)
    private OffsetDateTime lockedAt;

    @Column(length = 500)
    private String reason;

    @PrePersist
    void prePersist() {
        if (lockedAt == null) lockedAt = OffsetDateTime.now();
    }

    public UUID getUserId() { return userId; }
    public void setUserId(UUID userId) { this.userId = userId; }
    public UUID getLockedBy() { return lockedBy; }
    public void setLockedBy(UUID lockedBy) { this.lockedBy = lockedBy; }
    public OffsetDateTime getLockedAt() { return lockedAt; }
    public void setLockedAt(OffsetDateTime lockedAt) { this.lockedAt = lockedAt; }
    public String getReason() { return reason; }
    public void setReason(String reason) { this.reason = reason; }
}

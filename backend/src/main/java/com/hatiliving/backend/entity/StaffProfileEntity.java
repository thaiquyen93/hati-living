package com.hatiliving.backend.entity;

import jakarta.persistence.*;
import java.time.OffsetDateTime;
import java.util.UUID;

@Entity
@Table(name = "staff_profiles", schema = "hati")
public class StaffProfileEntity {
    @Id
    @Column(name = "user_id")
    private UUID userId;

    @Column(name = "level_id", nullable = false)
    private UUID levelId;

    @Column(name = "bank_name", length = 120)
    private String bankName;

    @Column(name = "bank_account_no", length = 40)
    private String bankAccountNo;

    @Column(name = "bank_account_name", length = 120)
    private String bankAccountName;

    @Column(name = "updated_by")
    private UUID updatedBy;

    @Column(name = "change_reason")
    private String changeReason;

    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime updatedAt;

    @PrePersist
    @PreUpdate
    void touch() {
        updatedAt = OffsetDateTime.now();
    }

    public UUID getUserId() { return userId; }
    public void setUserId(UUID userId) { this.userId = userId; }
    public UUID getLevelId() { return levelId; }
    public void setLevelId(UUID levelId) { this.levelId = levelId; }
    public String getBankName() { return bankName; }
    public void setBankName(String bankName) { this.bankName = bankName; }
    public String getBankAccountNo() { return bankAccountNo; }
    public void setBankAccountNo(String bankAccountNo) { this.bankAccountNo = bankAccountNo; }
    public String getBankAccountName() { return bankAccountName; }
    public void setBankAccountName(String bankAccountName) { this.bankAccountName = bankAccountName; }
    public UUID getUpdatedBy() { return updatedBy; }
    public void setUpdatedBy(UUID updatedBy) { this.updatedBy = updatedBy; }
    public String getChangeReason() { return changeReason; }
    public void setChangeReason(String changeReason) { this.changeReason = changeReason; }
    public OffsetDateTime getUpdatedAt() { return updatedAt; }
}

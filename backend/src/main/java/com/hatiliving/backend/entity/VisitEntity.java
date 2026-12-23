package com.hatiliving.backend.entity;

import jakarta.persistence.*;
import java.time.OffsetDateTime;
import java.util.UUID;

@Entity
@Table(name = "visits", schema = "hati")
public class VisitEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "visit_code", nullable = false, unique = true, length = 32)
    private String visitCode;

    @Column(name = "room_id", nullable = false)
    private UUID roomId;

    @Column(name = "customer_id", nullable = false)
    private UUID customerId;

    @Column(name = "ctv_id")
    private UUID ctvId;

    @Column(name = "saler_id")
    private UUID salerId;

    @Column(name = "visit_source", nullable = false, length = 24)
    private String visitSource; // ctv_referral | saler_direct

    @Column(name = "scheduled_at", nullable = false)
    private OffsetDateTime scheduledAt;

    @Column(name = "claimed_at")
    private OffsetDateTime claimedAt;

    @Column(name = "visited_at")
    private OffsetDateTime visitedAt;

    @Column(nullable = false, length = 24)
    private String status = "pending_claim"; // pending_claim | claimed | visited_no_deal | closed | cancelled

    @Column(name = "customer_note", length = 500)
    private String customerNote;

    @Column(name = "outcome_note", length = 1000)
    private String outcomeNote;

    @Column(name = "cancelled_by")
    private UUID cancelledBy;

    @Column(name = "cancelled_reason", length = 500)
    private String cancelledReason;

    @Column(nullable = false)
    private int rev = 1;

    @Column(name = "created_at", nullable = false, updatable = false)
    private OffsetDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime updatedAt;

    @PrePersist
    void prePersist() {
        OffsetDateTime now = OffsetDateTime.now();
        if (createdAt == null) createdAt = now;
        updatedAt = now;
    }

    @PreUpdate
    void preUpdate() {
        updatedAt = OffsetDateTime.now();
    }

    public UUID getId() { return id; }
    public String getVisitCode() { return visitCode; }
    public void setVisitCode(String visitCode) { this.visitCode = visitCode; }
    public UUID getRoomId() { return roomId; }
    public void setRoomId(UUID roomId) { this.roomId = roomId; }
    public UUID getCustomerId() { return customerId; }
    public void setCustomerId(UUID customerId) { this.customerId = customerId; }
    public UUID getCtvId() { return ctvId; }
    public void setCtvId(UUID ctvId) { this.ctvId = ctvId; }
    public UUID getSalerId() { return salerId; }
    public void setSalerId(UUID salerId) { this.salerId = salerId; }
    public String getVisitSource() { return visitSource; }
    public void setVisitSource(String visitSource) { this.visitSource = visitSource; }
    public OffsetDateTime getScheduledAt() { return scheduledAt; }
    public void setScheduledAt(OffsetDateTime scheduledAt) { this.scheduledAt = scheduledAt; }
    public OffsetDateTime getClaimedAt() { return claimedAt; }
    public void setClaimedAt(OffsetDateTime claimedAt) { this.claimedAt = claimedAt; }
    public OffsetDateTime getVisitedAt() { return visitedAt; }
    public void setVisitedAt(OffsetDateTime visitedAt) { this.visitedAt = visitedAt; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getCustomerNote() { return customerNote; }
    public void setCustomerNote(String customerNote) { this.customerNote = customerNote; }
    public String getOutcomeNote() { return outcomeNote; }
    public void setOutcomeNote(String outcomeNote) { this.outcomeNote = outcomeNote; }
    public UUID getCancelledBy() { return cancelledBy; }
    public void setCancelledBy(UUID cancelledBy) { this.cancelledBy = cancelledBy; }
    public String getCancelledReason() { return cancelledReason; }
    public void setCancelledReason(String cancelledReason) { this.cancelledReason = cancelledReason; }
    public int getRev() { return rev; }
    public void setRev(int rev) { this.rev = rev; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
    public OffsetDateTime getUpdatedAt() { return updatedAt; }
}

package com.hatiliving.backend.entity;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.UUID;

@Entity
@Table(name = "rooms", schema = "hati")
public class RoomEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "building_id", nullable = false)
    private UUID buildingId;

    @Column(name = "room_code", nullable = false, length = 32)
    private String roomCode;

    private Integer floor;

    @Column(name = "unit_label", length = 30)
    private String unitLabel;

    @Column(name = "room_name", nullable = false, length = 200)
    private String roomName;

    @Column(nullable = false)
    private long price;

    @Column(name = "discount_price")
    private Long discountPrice;

    @Column(precision = 8, scale = 2)
    private BigDecimal area;

    @Column(nullable = false, length = 32)
    private String design;

    @Column(name = "move_in_time", length = 100)
    private String moveInTime;

    @Column(name = "deposit_months", precision = 4, scale = 2)
    private BigDecimal depositMonths;

    @Column(length = 6000)
    private String description;

    @Column(nullable = false, length = 16)
    private String status = "available"; // available | reserved | rented | maintenance

    @Column(name = "approval_status", nullable = false, length = 16)
    private String approvalStatus = "pending"; // pending | approved | rejected

    @Column(name = "rejection_reason", length = 1000)
    private String rejectionReason;

    @Column(name = "created_by", nullable = false)
    private UUID createdBy;

    @Column(name = "approved_by")
    private UUID approvedBy;

    @Column(name = "approved_at")
    private OffsetDateTime approvedAt;

    @Column(name = "last_verified_by")
    private UUID lastVerifiedBy;

    @Column(name = "last_verified_at")
    private OffsetDateTime lastVerifiedAt;

    @Column(name = "reserved_at")
    private OffsetDateTime reservedAt;

    @Column(name = "rented_at")
    private OffsetDateTime rentedAt;

    @Column(name = "expected_available_at")
    private LocalDate expectedAvailableAt;

    @Column(name = "deleted_at")
    private OffsetDateTime deletedAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    private OffsetDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime updatedAt;

    @PrePersist
    void prePersist() {
        OffsetDateTime now = OffsetDateTime.now();
        if (createdAt == null) createdAt = now;
        updatedAt = now;
        if (roomName != null) roomName = roomName.trim();
        if (roomCode != null) roomCode = roomCode.trim().toUpperCase();
    }

    @PreUpdate
    void preUpdate() {
        updatedAt = OffsetDateTime.now();
        if (roomName != null) roomName = roomName.trim();
        if (roomCode != null) roomCode = roomCode.trim().toUpperCase();
    }

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public UUID getBuildingId() { return buildingId; }
    public void setBuildingId(UUID buildingId) { this.buildingId = buildingId; }
    public String getRoomCode() { return roomCode; }
    public void setRoomCode(String roomCode) { this.roomCode = roomCode; }
    public Integer getFloor() { return floor; }
    public void setFloor(Integer floor) { this.floor = floor; }
    public String getUnitLabel() { return unitLabel; }
    public void setUnitLabel(String unitLabel) { this.unitLabel = unitLabel; }
    public String getRoomName() { return roomName; }
    public void setRoomName(String roomName) { this.roomName = roomName; }
    public long getPrice() { return price; }
    public void setPrice(long price) { this.price = price; }
    public Long getDiscountPrice() { return discountPrice; }
    public void setDiscountPrice(Long discountPrice) { this.discountPrice = discountPrice; }
    public BigDecimal getArea() { return area; }
    public void setArea(BigDecimal area) { this.area = area; }
    public String getDesign() { return design; }
    public void setDesign(String design) { this.design = design; }
    public String getMoveInTime() { return moveInTime; }
    public void setMoveInTime(String moveInTime) { this.moveInTime = moveInTime; }
    public BigDecimal getDepositMonths() { return depositMonths; }
    public void setDepositMonths(BigDecimal depositMonths) { this.depositMonths = depositMonths; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getApprovalStatus() { return approvalStatus; }
    public void setApprovalStatus(String approvalStatus) { this.approvalStatus = approvalStatus; }
    public String getRejectionReason() { return rejectionReason; }
    public void setRejectionReason(String rejectionReason) { this.rejectionReason = rejectionReason; }
    public UUID getCreatedBy() { return createdBy; }
    public void setCreatedBy(UUID createdBy) { this.createdBy = createdBy; }
    public UUID getApprovedBy() { return approvedBy; }
    public void setApprovedBy(UUID approvedBy) { this.approvedBy = approvedBy; }
    public OffsetDateTime getApprovedAt() { return approvedAt; }
    public void setApprovedAt(OffsetDateTime approvedAt) { this.approvedAt = approvedAt; }
    public UUID getLastVerifiedBy() { return lastVerifiedBy; }
    public void setLastVerifiedBy(UUID lastVerifiedBy) { this.lastVerifiedBy = lastVerifiedBy; }
    public OffsetDateTime getLastVerifiedAt() { return lastVerifiedAt; }
    public void setLastVerifiedAt(OffsetDateTime lastVerifiedAt) { this.lastVerifiedAt = lastVerifiedAt; }
    public OffsetDateTime getReservedAt() { return reservedAt; }
    public void setReservedAt(OffsetDateTime reservedAt) { this.reservedAt = reservedAt; }
    public OffsetDateTime getRentedAt() { return rentedAt; }
    public void setRentedAt(OffsetDateTime rentedAt) { this.rentedAt = rentedAt; }
    public LocalDate getExpectedAvailableAt() { return expectedAvailableAt; }
    public void setExpectedAvailableAt(LocalDate expectedAvailableAt) { this.expectedAvailableAt = expectedAvailableAt; }
    public OffsetDateTime getDeletedAt() { return deletedAt; }
    public void setDeletedAt(OffsetDateTime deletedAt) { this.deletedAt = deletedAt; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
    public OffsetDateTime getUpdatedAt() { return updatedAt; }
}

package com.hatiliving.backend.entity;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;

@Entity
@Table(name = "room_private_details", schema = "hati")
public class RoomPrivateDetailEntity {
    @Id
    @Column(name = "room_id")
    private UUID roomId;

    @Column(name = "landlord_override_id")
    private UUID landlordOverrideId;

    @Column(name = "commission_type", length = 20)
    private String commissionType; // percentage | fixed | months | negotiable

    @Column(name = "commission_value", precision = 14, scale = 2)
    private BigDecimal commissionValue;

    @Column(name = "commission_payment_terms", length = 500)
    private String commissionPaymentTerms;

    @Column(name = "commission_policy", length = 2000)
    private String commissionPolicy;

    @Column(name = "minimum_lease_months")
    private Integer minimumLeaseMonths;

    @Column(name = "internal_note", length = 2000)
    private String internalNote;

    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime updatedAt;

    @PrePersist
    @PreUpdate
    void touch() {
        updatedAt = OffsetDateTime.now();
    }

    public UUID getRoomId() { return roomId; }
    public void setRoomId(UUID roomId) { this.roomId = roomId; }
    public UUID getLandlordOverrideId() { return landlordOverrideId; }
    public void setLandlordOverrideId(UUID landlordOverrideId) { this.landlordOverrideId = landlordOverrideId; }
    public String getCommissionType() { return commissionType; }
    public void setCommissionType(String commissionType) { this.commissionType = commissionType; }
    public BigDecimal getCommissionValue() { return commissionValue; }
    public void setCommissionValue(BigDecimal commissionValue) { this.commissionValue = commissionValue; }
    public String getCommissionPaymentTerms() { return commissionPaymentTerms; }
    public void setCommissionPaymentTerms(String commissionPaymentTerms) { this.commissionPaymentTerms = commissionPaymentTerms; }
    public String getCommissionPolicy() { return commissionPolicy; }
    public void setCommissionPolicy(String commissionPolicy) { this.commissionPolicy = commissionPolicy; }
    public Integer getMinimumLeaseMonths() { return minimumLeaseMonths; }
    public void setMinimumLeaseMonths(Integer minimumLeaseMonths) { this.minimumLeaseMonths = minimumLeaseMonths; }
    public String getInternalNote() { return internalNote; }
    public void setInternalNote(String internalNote) { this.internalNote = internalNote; }
    public OffsetDateTime getUpdatedAt() { return updatedAt; }
}

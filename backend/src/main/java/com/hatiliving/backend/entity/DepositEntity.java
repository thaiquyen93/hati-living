package com.hatiliving.backend.entity;

import jakarta.persistence.*;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.UUID;

@Entity
@Table(name = "deposits", schema = "hati")
public class DepositEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "deposit_code", nullable = false, unique = true, length = 32)
    private String depositCode;

    // Strict 3NF: references visit_id ONLY (no duplicated room_id / customer_id / ctv_id / saler_id)
    @Column(name = "visit_id", nullable = false, unique = true)
    private UUID visitId;

    @Column(name = "deal_date", nullable = false)
    private LocalDate dealDate;

    @Column(name = "lease_months", nullable = false)
    private int leaseMonths = 12;

    @Column(name = "rent_price", nullable = false)
    private long rentPrice;

    @Column(name = "deposit_amount", nullable = false)
    private long depositAmount;

    @Column(name = "landlord_commission_gross", nullable = false)
    private long landlordCommissionGross;

    @Column(name = "customer_support_cost", nullable = false)
    private long customerSupportCost = 0L;

    @Column(name = "payroll_eligible", nullable = false)
    private boolean payrollEligible = true;

    @Column(name = "admin_commission_override")
    private Long adminCommissionOverride;

    @Column(nullable = false, length = 16)
    private String status = "submitted"; // submitted | approved | rejected | cancelled

    @Column(name = "submitted_by", nullable = false)
    private UUID submittedBy;

    @Column(name = "reviewed_by")
    private UUID reviewedBy;

    @Column(name = "reviewed_at")
    private OffsetDateTime reviewedAt;

    @Column(name = "review_note", length = 500)
    private String reviewNote;

    @Column(name = "customer_signature")
    private String customerSignature;

    @Column(name = "customer_signed_at")
    private OffsetDateTime customerSignedAt;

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
        if (dealDate == null) dealDate = LocalDate.now();
    }

    @PreUpdate
    void preUpdate() {
        updatedAt = OffsetDateTime.now();
    }

    public UUID getId() { return id; }
    public String getDepositCode() { return depositCode; }
    public void setDepositCode(String depositCode) { this.depositCode = depositCode; }
    public UUID getVisitId() { return visitId; }
    public void setVisitId(UUID visitId) { this.visitId = visitId; }
    public LocalDate getDealDate() { return dealDate; }
    public void setDealDate(LocalDate dealDate) { this.dealDate = dealDate; }
    public int getLeaseMonths() { return leaseMonths; }
    public void setLeaseMonths(int leaseMonths) { this.leaseMonths = leaseMonths; }
    public long getRentPrice() { return rentPrice; }
    public void setRentPrice(long rentPrice) { this.rentPrice = rentPrice; }
    public long getDepositAmount() { return depositAmount; }
    public void setDepositAmount(long depositAmount) { this.depositAmount = depositAmount; }
    public long getLandlordCommissionGross() { return landlordCommissionGross; }
    public void setLandlordCommissionGross(long landlordCommissionGross) { this.landlordCommissionGross = landlordCommissionGross; }
    public long getCustomerSupportCost() { return customerSupportCost; }
    public void setCustomerSupportCost(long customerSupportCost) { this.customerSupportCost = customerSupportCost; }
    public boolean isPayrollEligible() { return payrollEligible; }
    public void setPayrollEligible(boolean payrollEligible) { this.payrollEligible = payrollEligible; }
    public Long getAdminCommissionOverride() { return adminCommissionOverride; }
    public void setAdminCommissionOverride(Long adminCommissionOverride) { this.adminCommissionOverride = adminCommissionOverride; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public UUID getSubmittedBy() { return submittedBy; }
    public void setSubmittedBy(UUID submittedBy) { this.submittedBy = submittedBy; }
    public UUID getReviewedBy() { return reviewedBy; }
    public void setReviewedBy(UUID reviewedBy) { this.reviewedBy = reviewedBy; }
    public OffsetDateTime getReviewedAt() { return reviewedAt; }
    public void setReviewedAt(OffsetDateTime reviewedAt) { this.reviewedAt = reviewedAt; }
    public String getReviewNote() { return reviewNote; }
    public void setReviewNote(String reviewNote) { this.reviewNote = reviewNote; }
    public String getCustomerSignature() { return customerSignature; }
    public void setCustomerSignature(String customerSignature) { this.customerSignature = customerSignature; }
    public OffsetDateTime getCustomerSignedAt() { return customerSignedAt; }
    public void setCustomerSignedAt(OffsetDateTime customerSignedAt) { this.customerSignedAt = customerSignedAt; }
    public int getRev() { return rev; }
    public void setRev(int rev) { this.rev = rev; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
    public OffsetDateTime getUpdatedAt() { return updatedAt; }
}

package com.hatiliving.backend.entity;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;

@Entity
@Table(name = "payroll_snapshots", schema = "hati")
public class PayrollSnapshotEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "period_id", nullable = false)
    private UUID periodId;

    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @Column(name = "level_id", nullable = false)
    private UUID levelId;

    @Column(name = "policy_rule_id")
    private UUID policyRuleId;

    @Column(name = "successful_visits_count", nullable = false)
    private int successfulVisitsCount;

    @Column(name = "closed_deals_count", nullable = false)
    private int closedDealsCount;

    @Column(name = "net_revenue", nullable = false)
    private long netRevenue;

    @Column(name = "applied_pct", nullable = false, precision = 5, scale = 2)
    private BigDecimal appliedPct;

    @Column(name = "calculated_commission", nullable = false)
    private long calculatedCommission;

    @Column(name = "adjustment_amount", nullable = false)
    private long adjustmentAmount;

    @Column(name = "total_payable", nullable = false)
    private long totalPayable;

    @Column(name = "locked_at", nullable = false)
    private OffsetDateTime lockedAt;

    @PrePersist
    void prePersist() {
        if (lockedAt == null) lockedAt = OffsetDateTime.now();
    }

    public UUID getId() { return id; }
    public UUID getPeriodId() { return periodId; }
    public void setPeriodId(UUID periodId) { this.periodId = periodId; }
    public UUID getUserId() { return userId; }
    public void setUserId(UUID userId) { this.userId = userId; }
    public UUID getLevelId() { return levelId; }
    public void setLevelId(UUID levelId) { this.levelId = levelId; }
    public UUID getPolicyRuleId() { return policyRuleId; }
    public void setPolicyRuleId(UUID policyRuleId) { this.policyRuleId = policyRuleId; }
    public int getSuccessfulVisitsCount() { return successfulVisitsCount; }
    public void setSuccessfulVisitsCount(int successfulVisitsCount) { this.successfulVisitsCount = successfulVisitsCount; }
    public int getClosedDealsCount() { return closedDealsCount; }
    public void setClosedDealsCount(int closedDealsCount) { this.closedDealsCount = closedDealsCount; }
    public long getNetRevenue() { return netRevenue; }
    public void setNetRevenue(long netRevenue) { this.netRevenue = netRevenue; }
    public BigDecimal getAppliedPct() { return appliedPct; }
    public void setAppliedPct(BigDecimal appliedPct) { this.appliedPct = appliedPct; }
    public long getCalculatedCommission() { return calculatedCommission; }
    public void setCalculatedCommission(long calculatedCommission) { this.calculatedCommission = calculatedCommission; }
    public long getAdjustmentAmount() { return adjustmentAmount; }
    public void setAdjustmentAmount(long adjustmentAmount) { this.adjustmentAmount = adjustmentAmount; }
    public long getTotalPayable() { return totalPayable; }
    public void setTotalPayable(long totalPayable) { this.totalPayable = totalPayable; }
    public OffsetDateTime getLockedAt() { return lockedAt; }
}

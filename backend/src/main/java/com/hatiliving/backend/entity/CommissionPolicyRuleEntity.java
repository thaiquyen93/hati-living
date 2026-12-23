package com.hatiliving.backend.entity;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.util.UUID;

@Entity
@Table(name = "commission_policy_rules", schema = "hati")
public class CommissionPolicyRuleEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "policy_version_id", nullable = false)
    private UUID policyVersionId;

    @Column(name = "level_id", nullable = false)
    private UUID levelId;

    @Column(name = "min_closed_deals", nullable = false)
    private int minClosedDeals;

    @Column(name = "max_closed_deals")
    private Integer maxClosedDeals;

    @Column(name = "commission_pct", nullable = false, precision = 5, scale = 2)
    private BigDecimal commissionPct;

    @Column(name = "per_deal_bonus", nullable = false)
    private long perDealBonus = 0L;

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public UUID getPolicyVersionId() { return policyVersionId; }
    public void setPolicyVersionId(UUID policyVersionId) { this.policyVersionId = policyVersionId; }
    public UUID getLevelId() { return levelId; }
    public void setLevelId(UUID levelId) { this.levelId = levelId; }
    public int getMinClosedDeals() { return minClosedDeals; }
    public void setMinClosedDeals(int minClosedDeals) { this.minClosedDeals = minClosedDeals; }
    public Integer getMaxClosedDeals() { return maxClosedDeals; }
    public void setMaxClosedDeals(Integer maxClosedDeals) { this.maxClosedDeals = maxClosedDeals; }
    public BigDecimal getCommissionPct() { return commissionPct; }
    public void setCommissionPct(BigDecimal commissionPct) { this.commissionPct = commissionPct; }
    public long getPerDealBonus() { return perDealBonus; }
    public void setPerDealBonus(long perDealBonus) { this.perDealBonus = perDealBonus; }
}

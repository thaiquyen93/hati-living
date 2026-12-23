package com.hatiliving.backend.service;

import com.hatiliving.backend.config.AppProperties;
import com.hatiliving.backend.entity.*;
import com.hatiliving.backend.repository.*;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.UUID;

@Component
public class ReferenceBootstrapRunner implements ApplicationRunner {
    private final AppProperties props;
    private final UserRepository userRepo;
    private final CommissionLevelRepository levelRepo;
    private final CommissionPolicyVersionRepository policyRepo;
    private final CommissionPolicyRuleRepository ruleRepo;
    private final DisplaySettingRepository displayRepo;
    private final PasswordEncoder passwordEncoder;

    public ReferenceBootstrapRunner(AppProperties props, UserRepository userRepo,
                                    CommissionLevelRepository levelRepo,
                                    CommissionPolicyVersionRepository policyRepo,
                                    CommissionPolicyRuleRepository ruleRepo,
                                    DisplaySettingRepository displayRepo,
                                    PasswordEncoder passwordEncoder) {
        this.props = props;
        this.userRepo = userRepo;
        this.levelRepo = levelRepo;
        this.policyRepo = policyRepo;
        this.ruleRepo = ruleRepo;
        this.displayRepo = displayRepo;
        this.passwordEncoder = passwordEncoder;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        seedReferenceDataIfNeeded();
        bootstrapFirstAdminIfConfigured();
    }

    private void bootstrapFirstAdminIfConfigured() {
        if (userRepo.count() > 0) return;

        String rawEmail = props.getBootstrap().getAdminEmail();
        String rawPassword = props.getBootstrap().getAdminPassword();
        if (rawEmail == null || rawEmail.isBlank() || rawPassword == null || rawPassword.length() < 10) {
            return;
        }
        String email = rawEmail.trim().toLowerCase();
        if (!email.matches("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$")) {
            return;
        }
        String rawName = props.getBootstrap().getAdminName();
        String fullName = (rawName == null || rawName.isBlank()) ? "Quản trị viên HATI" : rawName.trim();

        UserEntity admin = new UserEntity();
        admin.setUserCode("ADM-001");
        admin.setEmail(email);
        admin.setFullName(fullName);
        admin.setRole("admin");
        admin.setPasswordHash(passwordEncoder.encode(rawPassword));
        admin.setActive(true);
        admin.setMustChangePassword(false);
        userRepo.save(admin);
    }

    private void seedReferenceDataIfNeeded() {
        if (levelRepo.count() == 0) {
            CommissionLevelEntity sl1 = saveLevel("saler", "SL-L1", "Saler Level 1 (Tân binh)", 1);
            CommissionLevelEntity sl2 = saveLevel("saler", "SL-L2", "Saler Level 2 (Chính thức)", 2);
            CommissionLevelEntity sl3 = saveLevel("saler", "SL-L3", "Saler Level 3 (Senior)", 3);
            CommissionLevelEntity c1 = saveLevel("ctv", "CTV-L1", "CTV Level 1", 1);
            CommissionLevelEntity c2 = saveLevel("ctv", "CTV-L2", "CTV Level 2", 2);
            CommissionLevelEntity c3 = saveLevel("ctv", "CTV-L3", "CTV Level 3", 3);

            if (policyRepo.count() == 0) {
                CommissionPolicyVersionEntity v1 = new CommissionPolicyVersionEntity();
                v1.setVersionNo(1);
                v1.setName("Chính sách hoa hồng chuẩn v1");
                v1.setEffectiveFrom(LocalDate.of(2026, 12, 1));
                v1.setStatus("active");
                v1.setActivatedAt(OffsetDateTime.now());
                v1 = policyRepo.save(v1);

                saveRule(v1.getId(), sl1.getId(), 0, 2, "35.00", 0);
                saveRule(v1.getId(), sl1.getId(), 3, null, "45.00", 100000);
                saveRule(v1.getId(), sl2.getId(), 0, 3, "45.00", 0);
                saveRule(v1.getId(), sl2.getId(), 4, null, "55.00", 150000);
                saveRule(v1.getId(), sl3.getId(), 0, null, "60.00", 200000);
                saveRule(v1.getId(), c1.getId(), 0, 2, "20.00", 0);
                saveRule(v1.getId(), c1.getId(), 3, null, "25.00", 50000);
                saveRule(v1.getId(), c2.getId(), 0, null, "30.00", 100000);
                saveRule(v1.getId(), c3.getId(), 0, null, "35.00", 150000);
            }
        }
        if (displayRepo.count() == 0) {
            DisplaySettingEntity ds = new DisplaySettingEntity();
            ds.setKey("display");
            ds.setValue("{\"theme\":\"default\",\"preset\":\"classic\"}");
            displayRepo.save(ds);
        }
    }

    private CommissionLevelEntity saveLevel(String role, String code, String name, int order) {
        CommissionLevelEntity l = new CommissionLevelEntity();
        l.setRole(role);
        l.setCode(code);
        l.setName(name);
        l.setSortOrder(order);
        l.setActive(true);
        return levelRepo.save(l);
    }

    private void saveRule(UUID pid, UUID lid, int min, Integer max, String pct, long bonus) {
        CommissionPolicyRuleEntity r = new CommissionPolicyRuleEntity();
        r.setPolicyVersionId(pid);
        r.setLevelId(lid);
        r.setMinClosedDeals(min);
        r.setMaxClosedDeals(max);
        r.setCommissionPct(new BigDecimal(pct));
        r.setPerDealBonus(bonus);
        ruleRepo.save(r);
    }
}

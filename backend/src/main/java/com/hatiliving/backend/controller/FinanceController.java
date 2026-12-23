package com.hatiliving.backend.controller;

import com.hatiliving.backend.security.AuthUtils;
import com.hatiliving.backend.service.FinancePayrollService;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/finance")
public class FinanceController {
    private final FinancePayrollService financeService;

    public FinanceController(FinancePayrollService financeService) {
        this.financeService = financeService;
    }

    @GetMapping("/options")
    public Map<String, Object> options() {
        return financeService.options(AuthUtils.current());
    }

    @GetMapping("/overview")
    public Map<String, Object> overview(@RequestParam(required = false) String month) {
        LocalDate m = month != null && !month.isBlank() ? LocalDate.parse(month.length() == 7 ? month + "-01" : month) : LocalDate.now().withDayOfMonth(1);
        return financeService.overview(AuthUtils.requireRoles("admin"), m);
    }

    @GetMapping("/analytics")
    public Map<String, Object> analytics(@RequestParam(defaultValue = "1m") String range,
                                         @RequestParam(defaultValue = "approved") String scope) {
        return financeService.analytics(AuthUtils.requireRoles("admin"), range, scope);
    }

    @GetMapping("/deposits")
    public Map<String, Object> listDeposits(@RequestParam(required = false) String month) {
        LocalDate m = month != null && !month.isBlank() ? LocalDate.parse(month.length() == 7 ? month + "-01" : month) : null;
        return Map.of("rows", financeService.listDeposits(AuthUtils.current(), m));
    }

    @GetMapping("/deposits/{id}")
    public Map<String, Object> depositDetail(@PathVariable UUID id) {
        return financeService.getDepositDetail(AuthUtils.current(), id);
    }

    @PostMapping("/deposits")
    public Map<String, Object> submitDeposit(@RequestBody Map<String, Object> body) {
        return financeService.submitDeposit(AuthUtils.requireRoles("admin", "saler"), body);
    }

    @PostMapping("/deposits/{id}/decide")
    public Map<String, Object> decideDeposit(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
        boolean hasOverride = body.containsKey("admin_commission_override");
        Long overrideAmt = hasOverride && body.get("admin_commission_override") != null && !String.valueOf(body.get("admin_commission_override")).isBlank()
                ? Long.parseLong(String.valueOf(body.get("admin_commission_override"))) : null;
        Boolean eligible = body.get("payroll_eligible") instanceof Boolean b ? b : null;
        return financeService.decideOrConfigureDeposit(
                AuthUtils.requireRoles("admin"),
                id,
                String.valueOf(body.getOrDefault("action", "")),
                body.get("reason") != null ? String.valueOf(body.get("reason")) : null,
                eligible,
                overrideAmt,
                hasOverride
        );
    }

    @GetMapping("/policies")
    public List<Map<String, Object>> policies() {
        return financeService.listPolicies(AuthUtils.requireRoles("admin"));
    }

    @PostMapping("/policies")
    public Map<String, Object> createPolicy(@RequestBody Map<String, Object> body) {
        return financeService.createPolicyVersion(AuthUtils.requireRoles("admin"), body);
    }

    @PostMapping("/policies/{id}/activate")
    public Map<String, Object> activatePolicy(@PathVariable UUID id) {
        return financeService.activatePolicy(AuthUtils.requireRoles("admin"), id);
    }

    @GetMapping("/payroll/periods")
    public List<Map<String, Object>> listPeriods() {
        return financeService.listPeriods(AuthUtils.requireRoles("admin"));
    }

    @PostMapping("/payroll/periods")
    public Map<String, Object> openPeriod(@RequestBody Map<String, Object> body) {
        String raw = String.valueOf(body.get("month"));
        LocalDate month = LocalDate.parse(raw.length() == 7 ? raw + "-01" : raw);
        return financeService.openPeriod(AuthUtils.requireRoles("admin"), month);
    }

    @GetMapping("/payroll/periods/{id}")
    public Map<String, Object> periodDetail(@PathVariable UUID id) {
        return financeService.getPeriodDetail(AuthUtils.requireRoles("admin"), id);
    }

    @PostMapping("/payroll/periods/{id}/lock")
    public Map<String, Object> lockPeriod(@PathVariable UUID id) {
        return financeService.lockPeriod(AuthUtils.requireRoles("admin"), id);
    }

    @PostMapping("/payroll/periods/{id}/adjustments")
    public Map<String, Object> addAdjustment(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
        return financeService.addAdjustment(
                AuthUtils.requireRoles("admin"),
                id,
                UUID.fromString(String.valueOf(body.get("user_id"))),
                String.valueOf(body.getOrDefault("kind", "bonus")),
                Long.parseLong(String.valueOf(body.get("amount"))),
                String.valueOf(body.getOrDefault("reason", ""))
        );
    }

    @PostMapping("/payroll/periods/{id}/payments")
    public Map<String, Object> recordPayment(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
        LocalDate paidOn = body.get("paid_on") != null && !String.valueOf(body.get("paid_on")).isBlank()
                ? LocalDate.parse(String.valueOf(body.get("paid_on"))) : LocalDate.now();
        return financeService.recordPayment(
                AuthUtils.requireRoles("admin"),
                id,
                UUID.fromString(String.valueOf(body.get("user_id"))),
                Long.parseLong(String.valueOf(body.get("amount"))),
                paidOn,
                String.valueOf(body.getOrDefault("method", "bank")),
                body.get("reference_code") != null ? String.valueOf(body.get("reference_code")) : null
        );
    }
}

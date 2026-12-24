package com.hatiliving.backend.service;

import com.hatiliving.backend.config.ApiException;
import com.hatiliving.backend.entity.*;
import com.hatiliving.backend.repository.*;
import com.hatiliving.backend.security.HatiPrincipal;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.YearMonth;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.*;

@Service
public class FinancePayrollService {
    private static final DateTimeFormatter YM_COMPACT = DateTimeFormatter.ofPattern("yyyyMM");
    private static final DateTimeFormatter DD_MM = DateTimeFormatter.ofPattern("dd/MM");
    private static final String[] PIE_COLORS = {"#2563eb", "#ff5e00", "#0f766e", "#f59e0b", "#7c3aed", "#64748b"};

    private final DepositRepository depositRepo;
    private final VisitRepository visitRepo;
    private final RoomRepository roomRepo;
    private final BuildingRepository buildingRepo;
    private final CustomerRepository customerRepo;
    private final UserRepository userRepo;
    private final StaffProfileRepository profileRepo;
    private final CommissionLevelRepository levelRepo;
    private final CommissionPolicyVersionRepository policyRepo;
    private final CommissionPolicyRuleRepository ruleRepo;
    private final PayrollPeriodRepository periodRepo;
    private final PayrollAdjustmentRepository adjustmentRepo;
    private final PayrollPaymentRepository paymentRepo;
    private final PayrollSnapshotRepository snapshotRepo;
    private final TelegramOutboxRepository outboxRepo;
    private final TelegramTemplateService templateService;
    private final RoomPrivateDetailRepository privateRepo;
    private final RealtimeNotificationService realtimeNotif;

    public FinancePayrollService(DepositRepository depositRepo, VisitRepository visitRepo, RoomRepository roomRepo,
                                 BuildingRepository buildingRepo,
                                 CustomerRepository customerRepo, UserRepository userRepo, StaffProfileRepository profileRepo,
                                 CommissionLevelRepository levelRepo, CommissionPolicyVersionRepository policyRepo,
                                 CommissionPolicyRuleRepository ruleRepo, PayrollPeriodRepository periodRepo,
                                 PayrollAdjustmentRepository adjustmentRepo, PayrollPaymentRepository paymentRepo,
                                 PayrollSnapshotRepository snapshotRepo, TelegramOutboxRepository outboxRepo,
                                 TelegramTemplateService templateService, RoomPrivateDetailRepository privateRepo,
                                 RealtimeNotificationService realtimeNotif) {
        this.depositRepo = depositRepo;
        this.visitRepo = visitRepo;
        this.roomRepo = roomRepo;
        this.buildingRepo = buildingRepo;
        this.customerRepo = customerRepo;
        this.userRepo = userRepo;
        this.profileRepo = profileRepo;
        this.levelRepo = levelRepo;
        this.policyRepo = policyRepo;
        this.ruleRepo = ruleRepo;
        this.periodRepo = periodRepo;
        this.adjustmentRepo = adjustmentRepo;
        this.paymentRepo = paymentRepo;
        this.snapshotRepo = snapshotRepo;
        this.outboxRepo = outboxRepo;
        this.templateService = templateService;
        this.privateRepo = privateRepo;
        this.realtimeNotif = realtimeNotif;
    }

    public Map<String, Object> options(HatiPrincipal actor) {
        List<UserEntity> allActive = userRepo.findByRoleInAndActiveTrueOrderByFullNameAsc(List.of("admin", "saler", "ctv"));
        List<Map<String, Object>> staff = allActive.stream()
                .filter(u -> "admin".equals(u.getRole()) || "saler".equals(u.getRole()))
                .map(u -> Map.<String, Object>of("id", u.getId(), "name", u.getFullName(), "code", u.getUserCode(), "role", u.getRole()))
                .toList();
        List<Map<String, Object>> ctv = allActive.stream()
                .filter(u -> "ctv".equals(u.getRole()))
                .map(u -> Map.<String, Object>of("id", u.getId(), "name", u.getFullName(), "code", u.getUserCode()))
                .toList();
        List<Map<String, Object>> levels = levelRepo.findByActiveTrueOrderByRoleAscSortOrderAsc().stream()
                .map(l -> Map.<String, Object>of("id", l.getId(), "role", l.getRole(), "code", l.getCode(), "name", l.getName(), "sort_order", l.getSortOrder()))
                .toList();
        return Map.of(
                "me", Map.of("id", actor.userId(), "role", actor.role(), "name", actor.fullName(), "code", actor.userCode()),
                "staff", staff,
                "ctv", ctv,
                "levels", levels
        );
    }

    public Map<String, Object> overview(HatiPrincipal admin, LocalDate monthStart) {
        if (!admin.isAdmin()) throw ApiException.forbidden("forbidden", "Chỉ Admin được xem tổng quan tài chính.");
        LocalDate from = monthStart.withDayOfMonth(1);
        LocalDate to = from.plusMonths(1);
        List<DepositEntity> monthDeposits = depositRepo
                .findByDealDateGreaterThanEqualAndDealDateLessThanOrderByDealDateDescCreatedAtDesc(from, to);

        long submittedCount = monthDeposits.stream().filter(d -> "submitted".equals(d.getStatus())).count();
        long approvedCount = monthDeposits.stream().filter(d -> "approved".equals(d.getStatus())).count();
        long cancelledCount = monthDeposits.stream().filter(d -> "rejected".equals(d.getStatus()) || "cancelled".equals(d.getStatus())).count();

        long gross = 0, support = 0, net = 0, depositTotal = 0;
        for (DepositEntity d : monthDeposits) {
            if ("approved".equals(d.getStatus())) {
                gross += d.getLandlordCommissionGross();
                support += d.getCustomerSupportCost();
                net += Math.max(0L, d.getLandlordCommissionGross() - d.getCustomerSupportCost());
                depositTotal += d.getDepositAmount();
            }
        }

        return Map.of(
                "month", from.toString(),
                "rooms", Map.of(
                        "available", roomRepo.countByDeletedAtIsNullAndStatusAndApprovalStatus("available", "approved"),
                        "pending_approval", roomRepo.countByDeletedAtIsNullAndApprovalStatus("pending"),
                        "rented", roomRepo.countByDeletedAtIsNullAndStatus("rented")
                ),
                "actors", Map.of(
                        "ctv_active", userRepo.countByRoleAndActiveTrue("ctv"),
                        "saler_active", userRepo.countByRoleAndActiveTrue("saler")
                ),
                "counts", Map.of(
                        "submitted", submittedCount,
                        "approved", approvedCount,
                        "cancelled", cancelledCount
                ),
                "approved", Map.of(
                        "gross", gross,
                        "support", support,
                        "net", net,
                        "deposit", depositTotal
                )
        );
    }

    public Map<String, Object> analytics(HatiPrincipal admin, String rangeInput, String scopeInput) {
        if (!admin.isAdmin()) throw ApiException.forbidden("forbidden", "Chỉ Admin được xem biểu đồ doanh thu.");
        String range = switch (rangeInput == null ? "1m" : rangeInput.trim().toLowerCase()) {
            case "7d" -> "7d";
            case "3m" -> "3m";
            default -> "1m";
        };
        String scope = "all".equalsIgnoreCase(scopeInput) ? "all" : "approved";

        LocalDate today = LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh"));
        int totalDays = switch (range) {
            case "7d" -> 7;
            case "3m" -> 90;
            default -> 30;
        };
        int bucketDays = "3m".equals(range) ? 7 : 1;
        LocalDate from = today.minusDays(totalDays - 1L);
        LocalDate toExclusive = today.plusDays(1L);
        LocalDate prevFrom = from.minusDays(totalDays);

        List<DepositEntity> fetched = depositRepo
                .findByDealDateGreaterThanEqualAndDealDateLessThanOrderByDealDateDescCreatedAtDesc(prevFrom, toExclusive);

        List<UUID> visitIds = fetched.stream().map(DepositEntity::getVisitId).distinct().toList();
        Map<UUID, VisitEntity> visitsById = new HashMap<>();
        if (!visitIds.isEmpty()) visitRepo.findAllById(visitIds).forEach(v -> visitsById.put(v.getId(), v));

        Set<UUID> roomIds = new HashSet<>();
        visitsById.values().forEach(v -> roomIds.add(v.getRoomId()));
        Map<UUID, RoomEntity> roomsById = new HashMap<>();
        if (!roomIds.isEmpty()) roomRepo.findAllById(roomIds).forEach(r -> roomsById.put(r.getId(), r));

        Set<UUID> buildingIds = new HashSet<>();
        roomsById.values().forEach(r -> buildingIds.add(r.getBuildingId()));
        Map<UUID, BuildingEntity> buildingsById = new HashMap<>();
        if (!buildingIds.isEmpty()) buildingRepo.findAllById(buildingIds).forEach(b -> buildingsById.put(b.getId(), b));

        long totalGross = 0, totalNet = 0, totalSupport = 0, totalDeposit = 0, dealsCount = 0;
        long prevGross = 0, prevNet = 0, prevDeals = 0;
        long pendingCount = 0, pendingGross = 0;
        long ctvAmount = 0, ctvCount = 0, directAmount = 0, directCount = 0;
        Map<String, long[]> byDistrict = new HashMap<>(); // [amount, count]

        // Build ordered time buckets for current window
        List<LocalDate[]> bucketBounds = new ArrayList<>();
        LocalDate cursor = from;
        while (!cursor.isAfter(today)) {
            LocalDate bEnd = cursor.plusDays(bucketDays - 1L);
            if (bEnd.isAfter(today)) bEnd = today;
            bucketBounds.add(new LocalDate[]{cursor, bEnd});
            cursor = bEnd.plusDays(1L);
        }
        long[] bGross = new long[bucketBounds.size()];
        long[] bNet = new long[bucketBounds.size()];
        long[] bSupport = new long[bucketBounds.size()];
        long[] bDeposit = new long[bucketBounds.size()];
        long[] bDeals = new long[bucketBounds.size()];

        for (DepositEntity d : fetched) {
            String st = d.getStatus();
            boolean inCurrent = !d.getDealDate().isBefore(from) && d.getDealDate().isBefore(toExclusive);
            if (inCurrent && "submitted".equals(st)) {
                pendingCount++;
                pendingGross += d.getLandlordCommissionGross();
            }
            boolean counted = "approved".equals(st) || ("all".equals(scope) && "submitted".equals(st));
            if (!counted) continue;

            long g = d.getLandlordCommissionGross();
            long sup = d.getCustomerSupportCost();
            long n = Math.max(0L, g - sup);

            if (!inCurrent) {
                prevGross += g;
                prevNet += n;
                prevDeals++;
                continue;
            }

            totalGross += g;
            totalNet += n;
            totalSupport += sup;
            totalDeposit += d.getDepositAmount();
            dealsCount++;

            VisitEntity v = visitsById.get(d.getVisitId());
            if (v != null && (v.getCtvId() != null || "ctv_referral".equals(v.getVisitSource()))) {
                ctvAmount += g;
                ctvCount++;
            } else {
                directAmount += g;
                directCount++;
            }

            String district = "Khác";
            if (v != null) {
                RoomEntity r = roomsById.get(v.getRoomId());
                if (r != null) {
                    BuildingEntity b = buildingsById.get(r.getBuildingId());
                    if (b != null && b.getDistrict() != null && !b.getDistrict().isBlank()) {
                        district = b.getDistrict().trim();
                    }
                }
            }
            long[] ds = byDistrict.computeIfAbsent(district, k -> new long[2]);
            ds[0] += g;
            ds[1] += 1;

            for (int i = 0; i < bucketBounds.size(); i++) {
                LocalDate[] bounds = bucketBounds.get(i);
                if (!d.getDealDate().isBefore(bounds[0]) && !d.getDealDate().isAfter(bounds[1])) {
                    bGross[i] += g;
                    bNet[i] += n;
                    bSupport[i] += sup;
                    bDeposit[i] += d.getDepositAmount();
                    bDeals[i] += 1;
                    break;
                }
            }
        }

        List<Map<String, Object>> series = new ArrayList<>();
        long cumGross = 0;
        for (int i = 0; i < bucketBounds.size(); i++) {
            cumGross += bGross[i];
            LocalDate bStart = bucketBounds.get(i)[0];
            LocalDate bEnd = bucketBounds.get(i)[1];
            double growthPct = 0;
            if (i > 0) {
                if (bGross[i - 1] > 0) growthPct = round1(((double) (bGross[i] - bGross[i - 1]) / bGross[i - 1]) * 100.0);
                else if (bGross[i] > 0) growthPct = 100.0;
            }
            Map<String, Object> pt = new LinkedHashMap<>();
            pt.put("label", bStart.format(DD_MM));
            pt.put("from", bStart.toString());
            pt.put("to", bEnd.toString());
            pt.put("gross", bGross[i]);
            pt.put("net", bNet[i]);
            pt.put("support", bSupport[i]);
            pt.put("deposit", bDeposit[i]);
            pt.put("deals", bDeals[i]);
            pt.put("cumulative_gross", cumGross);
            pt.put("growth_vs_prev_pct", growthPct);
            series.add(pt);
        }

        List<Map<String, Object>> pieBySource = List.of(
                pieSlice("ctv", "Nguồn CTV", ctvAmount, ctvCount, totalGross, "#ff5e00"),
                pieSlice("direct_saler", "Saler trực tiếp", directAmount, directCount, totalGross, "#2563eb")
        );

        long structTotal = Math.max(0L, totalNet + totalSupport);
        List<Map<String, Object>> pieByStructure = List.of(
                pieSlice("net", "Doanh thu thuần (Net)", totalNet, dealsCount, structTotal, "#0f766e"),
                pieSlice("support", "Hỗ trợ khách", totalSupport, dealsCount, structTotal, "#f59e0b")
        );

        List<Map.Entry<String, long[]>> sortedDistricts = byDistrict.entrySet().stream()
                .sorted((a, b) -> Long.compare(b.getValue()[0], a.getValue()[0]))
                .toList();
        List<Map<String, Object>> pieByDistrict = new ArrayList<>();
        long otherAmt = 0, otherCnt = 0;
        for (int i = 0; i < sortedDistricts.size(); i++) {
            var entry = sortedDistricts.get(i);
            if (i < 5) {
                pieByDistrict.add(pieSlice("d_" + i, entry.getKey(), entry.getValue()[0], entry.getValue()[1], totalGross, PIE_COLORS[i % PIE_COLORS.length]));
            } else {
                otherAmt += entry.getValue()[0];
                otherCnt += entry.getValue()[1];
            }
        }
        if (otherAmt > 0 || otherCnt > 0) {
            pieByDistrict.add(pieSlice("other", "Khác", otherAmt, otherCnt, totalGross, PIE_COLORS[5]));
        }

        Map<String, Object> summary = new LinkedHashMap<>();
        summary.put("range", range);
        summary.put("scope", scope);
        summary.put("date_from", from.toString());
        summary.put("date_to", today.toString());
        summary.put("total_gross", totalGross);
        summary.put("total_net", totalNet);
        summary.put("total_support", totalSupport);
        summary.put("total_deposit", totalDeposit);
        summary.put("deals_count", dealsCount);
        summary.put("prev_gross", prevGross);
        summary.put("prev_net", prevNet);
        summary.put("prev_deals", prevDeals);
        summary.put("gross_growth_pct", pctChange(totalGross, prevGross));
        summary.put("net_growth_pct", pctChange(totalNet, prevNet));
        summary.put("pending_count", pendingCount);
        summary.put("pending_gross", pendingGross);

        return Map.of(
                "summary", summary,
                "series", series,
                "pie_by_source", pieBySource,
                "pie_by_structure", pieByStructure,
                "pie_by_district", pieByDistrict
        );
    }

    private Map<String, Object> pieSlice(String key, String label, long amount, long count, long total, String color) {
        double pct = total > 0 ? round1(((double) amount / total) * 100.0) : 0.0;
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("key", key);
        m.put("label", label);
        m.put("amount", amount);
        m.put("count", count);
        m.put("percent", pct);
        m.put("color", color);
        return m;
    }

    private double pctChange(long curr, long prev) {
        if (prev <= 0) return curr > 0 ? 100.0 : 0.0;
        return round1(((double) (curr - prev) / prev) * 100.0);
    }

    private double round1(double v) {
        return BigDecimal.valueOf(v).setScale(1, RoundingMode.HALF_UP).doubleValue();
    }

    public List<Map<String, Object>> listDeposits(HatiPrincipal actor, LocalDate monthFilter) {
        List<DepositEntity> deposits = monthFilter != null
                ? depositRepo.findByDealDateGreaterThanEqualAndDealDateLessThanOrderByDealDateDescCreatedAtDesc(
                        monthFilter.withDayOfMonth(1), monthFilter.withDayOfMonth(1).plusMonths(1))
                : depositRepo.findAllByOrderByDealDateDescCreatedAtDesc();

        Map<UUID, VisitEntity> visits = new HashMap<>();
        visitRepo.findAll().forEach(v -> visits.put(v.getId(), v));
        Map<UUID, RoomEntity> rooms = new HashMap<>();
        roomRepo.findAll().forEach(r -> rooms.put(r.getId(), r));
        Map<UUID, CustomerEntity> customers = new HashMap<>();
        customerRepo.findAll().forEach(c -> customers.put(c.getId(), c));
        Map<UUID, UserEntity> users = new HashMap<>();
        userRepo.findAll().forEach(u -> users.put(u.getId(), u));

        return deposits.stream()
                .filter(d -> {
                    VisitEntity v = visits.get(d.getVisitId());
                    if (v == null) return false;
                    if (actor.isAdmin()) return true;
                    if (actor.isSaler()) return actor.userId().equals(v.getSalerId());
                    return actor.userId().equals(v.getCtvId());
                })
                .map(d -> toDepositRow(d, visits.get(d.getVisitId()), rooms, customers, users))
                .toList();
    }

    public Map<String, Object> getDepositDetail(HatiPrincipal actor, UUID depositId) {
        DepositEntity d = depositRepo.findById(depositId)
                .orElseThrow(() -> ApiException.notFound("not_found", "Không tìm thấy giao dịch đặt cọc."));
        VisitEntity v = visitRepo.findById(d.getVisitId())
                .orElseThrow(() -> ApiException.notFound("not_found", "Không tìm thấy lịch dẫn liên kết."));
        if (!actor.isAdmin()
                && !(actor.isSaler() && actor.userId().equals(v.getSalerId()))
                && !(actor.isCtv() && actor.userId().equals(v.getCtvId()))) {
            throw ApiException.forbidden("forbidden", "Bạn không có quyền xem giao dịch này.");
        }
        RoomEntity r = roomRepo.findById(v.getRoomId()).orElse(null);
        CustomerEntity c = customerRepo.findById(v.getCustomerId()).orElse(null);
        UserEntity saler = v.getSalerId() != null ? userRepo.findById(v.getSalerId()).orElse(null) : null;
        UserEntity ctv = v.getCtvId() != null ? userRepo.findById(v.getCtvId()).orElse(null) : null;
        UserEntity sub = userRepo.findById(d.getSubmittedBy()).orElse(null);

        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", d.getId());
        m.put("code", d.getDepositCode());
        m.put("visit_id", d.getVisitId());
        m.put("visit_code", v.getVisitCode());
        m.put("status", d.getStatus());
        m.put("deal_date", d.getDealDate());
        m.put("lease_months", d.getLeaseMonths());
        m.put("room_id", v.getRoomId());
        m.put("room_code", r != null ? r.getRoomCode() : null);
        m.put("room_name", r != null ? r.getRoomName() : "—");
        m.put("customer_name", c != null ? c.getFullName() : "—");
        m.put("customer_phone", c != null ? c.getPhone() : "—");
        m.put("rent", d.getRentPrice());
        m.put("deposit", d.getDepositAmount());
        m.put("gross", d.getLandlordCommissionGross());
        m.put("support", d.getCustomerSupportCost());
        m.put("net", Math.max(0L, d.getLandlordCommissionGross() - d.getCustomerSupportCost()));
        m.put("payroll_eligible", d.isPayrollEligible());
        m.put("admin_commission_override", d.getAdminCommissionOverride());
        m.put("review_note", d.getReviewNote());
        m.put("reviewed_at", d.getReviewedAt());
        m.put("customer_signature", d.getCustomerSignature());
        m.put("customer_signed_at", d.getCustomerSignedAt());
        m.put("saler", saler != null ? saler.getFullName() : null);
        m.put("ctv", ctv != null ? ctv.getFullName() : null);
        m.put("created_by", sub != null ? sub.getFullName() : null);
        return m;
    }

    @Transactional
    public Map<String, Object> submitDeposit(HatiPrincipal actor, Map<String, Object> body) {
        if (!actor.isAdmin() && !actor.isSaler()) {
            throw ApiException.forbidden("forbidden", "Chỉ Saler hoặc Admin được khai báo đặt cọc.");
        }
        VisitEntity visit;
        String visitIdStr = trimOrNull(body.get("visit_id"));
        if (visitIdStr != null) {
            visit = visitRepo.findByIdForUpdate(UUID.fromString(visitIdStr))
                    .orElseThrow(() -> ApiException.badRequest("invalid_visit_id", "Lịch dẫn không tồn tại."));
            if (!actor.isAdmin() && !actor.userId().equals(visit.getSalerId())) {
                throw ApiException.forbidden("forbidden", "Chỉ Saler nhận dẫn lịch này mới được khai báo cọc.");
            }
            if (depositRepo.findByVisitId(visit.getId()).isPresent()) {
                throw ApiException.conflict("visit_has_deal", "Lịch dẫn này đã có giao dịch đặt cọc.");
            }
        } else {
            // Direct walk-in closing without prior CTV ticket: atomically create visit first (strict 3NF)
            UUID roomId = UUID.fromString(reqText(body.get("room_id"), "Phòng chốt bắt buộc."));
            RoomEntity room = roomRepo.findByIdForUpdate(roomId).filter(r -> r.getDeletedAt() == null)
                    .orElseThrow(() -> ApiException.badRequest("invalid_room_id", "Phòng không hợp lệ."));
            String customerName = reqText(body.get("customer_name"), "Tên khách bắt buộc.");
            String phone = VisitService.normalizePhone(reqText(body.get("customer_phone"), "SĐT khách bắt buộc."));
            if (phone == null) throw ApiException.badRequest("invalid_customer_phone", "Số điện thoại khách không hợp lệ.");

            CustomerEntity customer = customerRepo.findByPhone(phone).orElseGet(CustomerEntity::new);
            customer.setFullName(customerName);
            customer.setPhone(phone);
            if (customer.getCreatedBy() == null) customer.setCreatedBy(actor.userId());
            customer = customerRepo.save(customer);

            visit = new VisitEntity();
            visit.setVisitCode("LD-" + String.format("%08d", visitRepo.count() + 10));
            visit.setRoomId(room.getId());
            visit.setCustomerId(customer.getId());
            visit.setSalerId(actor.userId());
            visit.setVisitSource("saler_direct");
            visit.setScheduledAt(OffsetDateTime.now());
            visit.setClaimedAt(OffsetDateTime.now());
            visit.setStatus("claimed");
            visit = visitRepo.save(visit);
        }

        LocalDate dealDate = body.get("deal_date") != null && !String.valueOf(body.get("deal_date")).isBlank()
                ? LocalDate.parse(String.valueOf(body.get("deal_date")))
                : LocalDate.now();
        int leaseMonths = body.get("lease_months") != null && !String.valueOf(body.get("lease_months")).isBlank()
                ? Integer.parseInt(String.valueOf(body.get("lease_months")))
                : 12;

        RoomEntity ticketRoom = roomRepo.findById(visit.getRoomId()).orElse(null);
        long rentPrice;
        String rawRent = trimOrNull(body.get("rent_price"));
        if (rawRent != null) {
            rentPrice = Long.parseLong(rawRent);
        } else if (ticketRoom != null) {
            rentPrice = ticketRoom.getDiscountPrice() != null ? ticketRoom.getDiscountPrice() : ticketRoom.getPrice();
        } else {
            throw ApiException.badRequest("invalid", "Không xác định được giá thuê phòng.");
        }

        String rawDeposit = trimOrNull(body.get("deposit_amount"));
        long depositAmt = rawDeposit != null ? Long.parseLong(rawDeposit) : 0L;

        long gross;
        String rawGross = trimOrNull(body.get("landlord_commission_gross"));
        if (rawGross != null) {
            gross = Long.parseLong(rawGross);
        } else {
            gross = estimateLandlordCommission(visit.getRoomId(), rentPrice);
        }

        String rawSupport = trimOrNull(body.get("customer_support_cost"));
        long support = rawSupport != null ? Long.parseLong(rawSupport) : 0L;
        if (rentPrice <= 0 || leaseMonths < 1 || leaseMonths > 120 || depositAmt < 0 || gross < 0 || support < 0) {
            throw ApiException.badRequest("invalid", "Số liệu đặt cọc không hợp lệ.");
        }

        String signature = trimOrNull(body.get("customer_signature"));
        if (signature != null) {
            if (!signature.startsWith("data:image/png;base64,") || signature.length() > 250_000) {
                throw ApiException.badRequest("invalid_signature", "Chữ ký khách hàng không hợp lệ (PNG tối đa 250 KB).");
            }
        }

        DepositEntity dep = new DepositEntity();
        dep.setDepositCode("DC-" + YM_COMPACT.format(dealDate) + "-" + String.format("%04d", depositRepo.count() + 1));
        dep.setVisitId(visit.getId());
        dep.setDealDate(dealDate);
        dep.setLeaseMonths(leaseMonths);
        dep.setRentPrice(rentPrice);
        dep.setDepositAmount(depositAmt);
        dep.setLandlordCommissionGross(gross);
        dep.setCustomerSupportCost(support);
        dep.setPayrollEligible(true);
        dep.setStatus("submitted");
        dep.setSubmittedBy(actor.userId());
        if (signature != null) {
            dep.setCustomerSignature(signature);
            dep.setCustomerSignedAt(OffsetDateTime.now());
        }
        dep = depositRepo.save(dep);

        // Sync room to 'reserved' when deposit submitted
        RoomEntity depRoom = roomRepo.findByIdForUpdate(visit.getRoomId()).orElse(null);
        if (depRoom != null && "available".equals(depRoom.getStatus()) && depRoom.getDeletedAt() == null) {
            depRoom.setStatus("reserved");
            depRoom.setReservedAt(OffsetDateTime.now());
            roomRepo.save(depRoom);
        }
        String depRoomLabel = depRoom != null
                ? ((depRoom.getRoomCode() != null ? depRoom.getRoomCode() + " - " : "") + depRoom.getRoomName())
                : "";
        String depCustomerName = customerRepo.findById(visit.getCustomerId())
                .map(CustomerEntity::getFullName)
                .orElse("");

        Map<String, String> depVars = new LinkedHashMap<>();
        depVars.put("deposit_code", dep.getDepositCode());
        depVars.put("visit_code", visit.getVisitCode());
        depVars.put("room", depRoomLabel);
        depVars.put("customer_name", depCustomerName);
        depVars.put("saler_name", actor.fullName());
        depVars.put("deposit_amount", String.format("%,d đ", dep.getDepositAmount()));
        depVars.put("rent_price", String.format("%,d đ", dep.getRentPrice()));

        TelegramOutboxEntity outbox = new TelegramOutboxEntity();
        outbox.setKind("deposit_notice");
        outbox.setDepositId(dep.getId());
        outbox.setNotice(templateService.render("deposit_notice", depVars));
        outbox.setState("pending");
        outboxRepo.save(outbox);

        realtimeNotif.notifyAdmins(
                "deposit_submitted_" + dep.getId(),
                "Khai báo đặt cọc mới: " + dep.getDepositCode(),
                actor.fullName() + " báo cọc " + String.format("%,d đ", dep.getDepositAmount())
                        + (!depRoomLabel.isBlank() ? " · " + depRoomLabel : "")
                        + (!depCustomerName.isBlank() ? " · Khách: " + depCustomerName : ""),
                "/finance/deposit?id=" + dep.getId(),
                "deposit_submitted"
        );

        return Map.of("id", dep.getId(), "code", dep.getDepositCode(), "visit_id", dep.getVisitId(), "status", dep.getStatus());
    }

    private long estimateLandlordCommission(UUID roomId, long rentPrice) {
        if (roomId == null || rentPrice <= 0) return 0L;
        RoomPrivateDetailEntity priv = privateRepo.findById(roomId).orElse(null);
        if (priv == null || priv.getCommissionValue() == null || priv.getCommissionType() == null) return 0L;
        BigDecimal val = priv.getCommissionValue();
        return switch (priv.getCommissionType()) {
            case "percentage" -> BigDecimal.valueOf(rentPrice)
                    .multiply(val)
                    .divide(BigDecimal.valueOf(100), 0, RoundingMode.HALF_UP)
                    .longValue();
            case "fixed" -> val.setScale(0, RoundingMode.HALF_UP).longValue();
            case "months" -> BigDecimal.valueOf(rentPrice)
                    .multiply(val)
                    .setScale(0, RoundingMode.HALF_UP)
                    .longValue();
            default -> 0L;
        };
    }

    @Transactional
    public Map<String, Object> decideOrConfigureDeposit(HatiPrincipal admin, UUID depositId, String action,
                                                        String reason, Boolean payrollEligible, Long overrideAmount, boolean hasOverride) {
        if (!admin.isAdmin()) throw ApiException.forbidden("forbidden", "Chỉ Admin được thực hiện thao tác này.");
        DepositEntity dep = depositRepo.findByIdForUpdate(depositId)
                .orElseThrow(() -> ApiException.notFound("not_found", "Không tìm thấy giao dịch."));
        VisitEntity visit = visitRepo.findByIdForUpdate(dep.getVisitId())
                .orElseThrow(() -> ApiException.notFound("not_found", "Không tìm thấy lịch dẫn."));

        if ("configure_deal".equals(action)) {
            if (payrollEligible != null) dep.setPayrollEligible(payrollEligible);
            if (hasOverride) dep.setAdminCommissionOverride(overrideAmount);
            depositRepo.save(dep);
            return Map.of("ok", true);
        }

        String nextStatus = switch (action) {
            case "approve" -> "approved";
            case "reject" -> "rejected";
            case "cancel" -> "cancelled";
            default -> throw ApiException.badRequest("bad_status", "Thao tác không hợp lệ.");
        };

        String prevStatus = dep.getStatus();
        dep.setStatus(nextStatus);
        dep.setReviewedBy(admin.userId());
        dep.setReviewedAt(OffsetDateTime.now());
        dep.setReviewNote(trimOrNull(reason));
        dep.setRev(dep.getRev() + 1);
        depositRepo.save(dep);

        RoomEntity room = roomRepo.findByIdForUpdate(visit.getRoomId()).orElse(null);
        if ("approved".equals(nextStatus)) {
            visit.setStatus("closed");
            if (visit.getVisitedAt() == null) visit.setVisitedAt(OffsetDateTime.now());
            visitRepo.save(visit);
            if (room != null && room.getDeletedAt() == null) {
                room.setStatus("rented");
                room.setRentedAt(OffsetDateTime.now());
                roomRepo.save(room);
            }
        } else {
            if ("approved".equals(prevStatus) && "closed".equals(visit.getStatus())) {
                visit.setStatus("visited_no_deal");
                visitRepo.save(visit);
            }
            if (room != null && ("reserved".equals(room.getStatus()) || "rented".equals(room.getStatus()))) {
                List<UUID> sameRoomVisits = visitRepo.findAll().stream()
                        .filter(v -> room.getId().equals(v.getRoomId())).map(VisitEntity::getId).toList();
                boolean otherActive = !sameRoomVisits.isEmpty() && depositRepo.existsByVisitIdInAndStatusInAndIdNot(
                        sameRoomVisits, List.of("submitted", "approved"), dep.getId());
                if (!otherActive) {
                    room.setStatus("available");
                    roomRepo.save(room);
                }
            }
        }
        return Map.of("ok", true);
    }

    // --- Commission Policy Versions (Immutable History) ---
    public List<Map<String, Object>> listPolicies(HatiPrincipal admin) {
        if (!admin.isAdmin()) throw ApiException.forbidden("forbidden", "Chỉ Admin được xem chính sách.");
        Map<UUID, CommissionLevelEntity> levels = new HashMap<>();
        levelRepo.findAll().forEach(l -> levels.put(l.getId(), l));

        return policyRepo.findAllByOrderByVersionNoDesc().stream().map(pv -> {
            List<Map<String, Object>> rules = ruleRepo.findByPolicyVersionId(pv.getId()).stream()
                    .map(r -> {
                        CommissionLevelEntity lvl = levels.get(r.getLevelId());
                        Map<String, Object> rm = new LinkedHashMap<>();
                        rm.put("id", r.getId());
                        rm.put("level_id", r.getLevelId());
                        rm.put("level_code", lvl != null ? lvl.getCode() : "");
                        rm.put("level_name", lvl != null ? lvl.getName() : "");
                        rm.put("role", lvl != null ? lvl.getRole() : "");
                        rm.put("min_closed_deals", r.getMinClosedDeals());
                        rm.put("max_closed_deals", r.getMaxClosedDeals());
                        rm.put("commission_pct", r.getCommissionPct());
                        rm.put("per_deal_bonus", r.getPerDealBonus());
                        return rm;
                    }).toList();
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", pv.getId());
            m.put("version_no", pv.getVersionNo());
            m.put("name", pv.getName());
            m.put("effective_from", pv.getEffectiveFrom());
            m.put("effective_to", pv.getEffectiveTo());
            m.put("status", pv.getStatus());
            m.put("note", pv.getNote());
            m.put("rules", rules);
            return m;
        }).toList();
    }

    @Transactional
    @SuppressWarnings("unchecked")
    public Map<String, Object> createPolicyVersion(HatiPrincipal admin, Map<String, Object> body) {
        if (!admin.isAdmin()) throw ApiException.forbidden("forbidden", "Chỉ Admin được tạo chính sách.");
        CommissionPolicyVersionEntity pv = new CommissionPolicyVersionEntity();
        pv.setVersionNo(policyRepo.findMaxVersionNo() + 1);
        pv.setName(reqText(body.get("name"), "Tên phiên bản chính sách bắt buộc."));
        pv.setEffectiveFrom(LocalDate.parse(reqText(body.get("effective_from"), "Ngày hiệu lực bắt buộc.")));
        pv.setStatus("draft");
        pv.setNote(trimOrNull(body.get("note")));
        pv.setCreatedBy(admin.userId());
        pv = policyRepo.save(pv);

        List<Map<String, Object>> rules = (List<Map<String, Object>>) body.getOrDefault("rules", List.of());
        Map<UUID, List<int[]>> intervalsByLevel = new HashMap<>();
        for (Map<String, Object> item : rules) {
            UUID levelId = UUID.fromString(String.valueOf(item.get("level_id")));
            int minDeals = Integer.parseInt(String.valueOf(item.get("min_closed_deals")));
            Integer maxDeals = trimOrNull(item.get("max_closed_deals")) != null
                    ? Integer.parseInt(String.valueOf(item.get("max_closed_deals"))) : null;
            if (minDeals < 0 || (maxDeals != null && maxDeals < minDeals)) {
                throw ApiException.badRequest("invalid_value", "Khoảng số phòng chốt không hợp lệ.");
            }
            int endBound = maxDeals == null ? Integer.MAX_VALUE : maxDeals;
            for (int[] prev : intervalsByLevel.computeIfAbsent(levelId, k -> new ArrayList<>())) {
                if (minDeals <= prev[1] && prev[0] <= endBound) {
                    throw ApiException.badRequest("overlapping_policy_tier", "Các bậc số phòng chốt bị chồng chéo.");
                }
            }
            intervalsByLevel.get(levelId).add(new int[]{minDeals, endBound});

            CommissionPolicyRuleEntity r = new CommissionPolicyRuleEntity();
            r.setPolicyVersionId(pv.getId());
            r.setLevelId(levelId);
            r.setMinClosedDeals(minDeals);
            r.setMaxClosedDeals(maxDeals);
            r.setCommissionPct(new BigDecimal(String.valueOf(item.get("commission_pct"))));
            r.setPerDealBonus(item.get("per_deal_bonus") != null ? Long.parseLong(String.valueOf(item.get("per_deal_bonus"))) : 0L);
            ruleRepo.save(r);
        }
        return Map.of("id", pv.getId(), "version_no", pv.getVersionNo());
    }

    @Transactional
    public Map<String, Object> activatePolicy(HatiPrincipal admin, UUID policyId) {
        if (!admin.isAdmin()) throw ApiException.forbidden("forbidden", "Chỉ Admin được kích hoạt chính sách.");
        CommissionPolicyVersionEntity draft = policyRepo.findByIdForUpdate(policyId)
                .orElseThrow(() -> ApiException.notFound("not_found", "Không tìm thấy phiên bản chính sách."));
        if (!"draft".equals(draft.getStatus())) {
            throw ApiException.badRequest("bad_status", "Chỉ phiên bản nháp mới có thể kích hoạt.");
        }
        policyRepo.findFirstByStatus("active").ifPresent(current -> {
            current.setStatus("retired");
            LocalDate end = draft.getEffectiveFrom().minusDays(1);
            current.setEffectiveTo(end.isBefore(current.getEffectiveFrom()) ? current.getEffectiveFrom() : end);
            policyRepo.save(current);
        });
        draft.setStatus("active");
        draft.setActivatedAt(OffsetDateTime.now());
        policyRepo.save(draft);
        return Map.of("ok", true);
    }

    // --- Monthly Payroll (Dynamic preview while open; immutable snapshots when locked) ---
    public List<Map<String, Object>> listPeriods(HatiPrincipal admin) {
        if (!admin.isAdmin()) throw ApiException.forbidden("forbidden", "Chỉ Admin được xem kỳ lương.");
        return periodRepo.findAllByOrderByPeriodMonthDesc().stream()
                .map(p -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("id", p.getId());
                    m.put("month", p.getPeriodMonth());
                    m.put("status", p.getStatus());
                    m.put("locked_at", p.getLockedAt());
                    return m;
                }).toList();
    }

    @Transactional
    public Map<String, Object> openPeriod(HatiPrincipal admin, LocalDate monthDate) {
        if (!admin.isAdmin()) throw ApiException.forbidden("forbidden", "Chỉ Admin được mở kỳ lương.");
        LocalDate periodMonth = monthDate.withDayOfMonth(1);
        Optional<PayrollPeriodEntity> existing = periodRepo.findByPeriodMonth(periodMonth);
        if (existing.isPresent()) {
            return Map.of("id", existing.get().getId(), "existing", true);
        }
        CommissionPolicyVersionEntity active = policyRepo.findFirstByStatus("active")
                .orElseThrow(() -> ApiException.badRequest("no_active_policy", "Chưa có chính sách hoa hồng đang áp dụng."));
        PayrollPeriodEntity period = new PayrollPeriodEntity();
        period.setPeriodMonth(periodMonth);
        period.setPolicyVersionId(active.getId());
        period.setStatus("open");
        period.setCreatedBy(admin.userId());
        period = periodRepo.save(period);
        return Map.of("id", period.getId(), "existing", false);
    }

    public Map<String, Object> getPeriodDetail(HatiPrincipal admin, UUID periodId) {
        if (!admin.isAdmin()) throw ApiException.forbidden("forbidden", "Chỉ Admin được xem bảng lương.");
        PayrollPeriodEntity period = periodRepo.findById(periodId)
                .orElseThrow(() -> ApiException.notFound("not_found", "Không tìm thấy kỳ lương."));

        List<Map<String, Object>> lines = "locked".equals(period.getStatus())
                ? snapshotLines(period) : computePreviewLines(period);

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("id", period.getId());
        res.put("month", period.getPeriodMonth());
        res.put("status", period.getStatus());
        res.put("locked_at", period.getLockedAt());
        res.put("lines", lines);
        return res;
    }

    @Transactional
    public Map<String, Object> lockPeriod(HatiPrincipal admin, UUID periodId) {
        if (!admin.isAdmin()) throw ApiException.forbidden("forbidden", "Chỉ Admin được khóa kỳ lương.");
        PayrollPeriodEntity period = periodRepo.findByIdForUpdate(periodId)
                .orElseThrow(() -> ApiException.notFound("not_found", "Không tìm thấy kỳ lương."));
        if ("locked".equals(period.getStatus())) {
            throw ApiException.badRequest("bad_status", "Kỳ lương này đã được khóa.");
        }

        List<ComputedLine> computed = computePreviewEntities(period);
        period.setStatus("locked");
        period.setLockedBy(admin.userId());
        period.setLockedAt(OffsetDateTime.now());
        periodRepo.save(period);

        for (ComputedLine c : computed) {
            PayrollSnapshotEntity s = new PayrollSnapshotEntity();
            s.setPeriodId(period.getId());
            s.setUserId(c.user.getId());
            s.setLevelId(c.level.getId());
            s.setPolicyRuleId(c.rule != null ? c.rule.getId() : null);
            s.setSuccessfulVisitsCount(c.successfulVisits);
            s.setClosedDealsCount(c.closedDeals);
            s.setNetRevenue(c.netRevenue);
            s.setAppliedPct(c.appliedPct);
            s.setCalculatedCommission(c.calculatedCommission);
            s.setAdjustmentAmount(c.adjustmentAmount);
            s.setTotalPayable(c.totalPayable);
            snapshotRepo.save(s);
        }
        return Map.of("ok", true);
    }

    @Transactional
    public Map<String, Object> addAdjustment(HatiPrincipal admin, UUID periodId, UUID userId, String kind, long amount, String reason) {
        if (!admin.isAdmin()) throw ApiException.forbidden("forbidden", "Chỉ Admin được thêm điều chỉnh lương.");
        PayrollPeriodEntity period = periodRepo.findByIdForUpdate(periodId)
                .orElseThrow(() -> ApiException.notFound("not_found", "Không tìm thấy kỳ lương."));
        if ("locked".equals(period.getStatus())) {
            throw ApiException.badRequest("bad_status", "Kỳ lương đã khóa không thể thêm điều chỉnh.");
        }
        PayrollAdjustmentEntity adj = new PayrollAdjustmentEntity();
        adj.setPeriodId(periodId);
        adj.setUserId(userId);
        adj.setKind("deduction".equals(kind) ? "deduction" : "bonus");
        adj.setAmount(amount);
        adj.setReason(reason.trim());
        adj.setCreatedBy(admin.userId());
        adjustmentRepo.save(adj);
        return Map.of("ok", true);
    }

    @Transactional
    public Map<String, Object> recordPayment(HatiPrincipal admin, UUID periodId, UUID userId, long amount, LocalDate paidOn,
                                             String method, String refCode) {
        if (!admin.isAdmin()) throw ApiException.forbidden("forbidden", "Chỉ Admin được ghi nhận thanh toán.");
        PayrollPaymentEntity pay = new PayrollPaymentEntity();
        pay.setPeriodId(periodId);
        pay.setUserId(userId);
        pay.setAmount(amount);
        pay.setPaidOn(paidOn != null ? paidOn : LocalDate.now());
        pay.setMethod(method != null && Set.of("bank", "cash", "other").contains(method) ? method : "bank");
        pay.setReferenceCode(trimOrNull(refCode));
        pay.setCreatedBy(admin.userId());
        paymentRepo.save(pay);
        return Map.of("ok", true);
    }

    // --- Dynamic Payroll Preview Computation Engine (3NF: zero derived data persisted while open) ---
    private record ComputedLine(UserEntity user, CommissionLevelEntity level, CommissionPolicyRuleEntity rule,
                                int successfulVisits, int closedDeals, long netRevenue, BigDecimal appliedPct,
                                long calculatedCommission, long adjustmentAmount, long totalPayable, long paidAmount) {}

    private List<ComputedLine> computePreviewEntities(PayrollPeriodEntity period) {
        LocalDate from = period.getPeriodMonth();
        LocalDate to = from.plusMonths(1);
        List<DepositEntity> monthDeposits = depositRepo
                .findByDealDateGreaterThanEqualAndDealDateLessThanOrderByDealDateDescCreatedAtDesc(from, to)
                .stream().filter(d -> "approved".equals(d.getStatus()) && d.isPayrollEligible()).toList();

        Map<UUID, VisitEntity> visitsById = new HashMap<>();
        visitRepo.findAll().forEach(v -> visitsById.put(v.getId(), v));

        Map<UUID, StaffProfileEntity> profiles = new HashMap<>();
        profileRepo.findAll().forEach(p -> profiles.put(p.getUserId(), p));
        Map<UUID, CommissionLevelEntity> levels = new HashMap<>();
        levelRepo.findAll().forEach(l -> levels.put(l.getId(), l));
        List<CommissionPolicyRuleEntity> rules = ruleRepo.findByPolicyVersionId(period.getPolicyVersionId());

        Map<UUID, Long> adjustmentsByUser = new HashMap<>();
        for (PayrollAdjustmentEntity a : adjustmentRepo.findByPeriodIdAndVoidedAtIsNull(period.getId())) {
            long delta = "deduction".equals(a.getKind()) ? -a.getAmount() : a.getAmount();
            adjustmentsByUser.merge(a.getUserId(), delta, Long::sum);
        }
        Map<UUID, Long> paymentsByUser = new HashMap<>();
        for (PayrollPaymentEntity p : paymentRepo.findByPeriodIdAndVoidedAtIsNull(period.getId())) {
            paymentsByUser.merge(p.getUserId(), p.getAmount(), Long::sum);
        }

        List<UserEntity> workers = userRepo.findByRoleInAndActiveTrueOrderByFullNameAsc(List.of("saler", "ctv"));
        List<ComputedLine> lines = new ArrayList<>();

        for (UserEntity u : workers) {
            StaffProfileEntity profile = profiles.get(u.getId());
            if (profile == null) continue;
            CommissionLevelEntity lvl = levels.get(profile.getLevelId());
            if (lvl == null) continue;

            int closedCount = 0;
            long netRevenue = 0;
            long overrideTotal = 0;
            long nonOverrideNet = 0;
            int nonOverrideCount = 0;

            for (DepositEntity d : monthDeposits) {
                VisitEntity v = visitsById.get(d.getVisitId());
                if (v == null) continue;
                boolean matchesActor = "saler".equals(u.getRole())
                        ? u.getId().equals(v.getSalerId())
                        : u.getId().equals(v.getCtvId());
                if (!matchesActor) continue;

                closedCount++;
                long net = Math.max(0L, d.getLandlordCommissionGross() - d.getCustomerSupportCost());
                netRevenue += net;
                if (d.getAdminCommissionOverride() != null) {
                    overrideTotal += d.getAdminCommissionOverride();
                } else {
                    nonOverrideNet += net;
                    nonOverrideCount++;
                }
            }

            final int dealsCount = closedCount;
            CommissionPolicyRuleEntity matchedRule = rules.stream()
                    .filter(r -> r.getLevelId().equals(lvl.getId())
                            && dealsCount >= r.getMinClosedDeals()
                            && (r.getMaxClosedDeals() == null || dealsCount <= r.getMaxClosedDeals()))
                    .findFirst().orElse(null);

            BigDecimal pct = matchedRule != null ? matchedRule.getCommissionPct() : BigDecimal.ZERO;
            long perDealBonus = matchedRule != null ? matchedRule.getPerDealBonus() : 0L;

            long ruleCommission = BigDecimal.valueOf(nonOverrideNet)
                    .multiply(pct)
                    .divide(BigDecimal.valueOf(100), 0, RoundingMode.DOWN)
                    .longValue() + (perDealBonus * nonOverrideCount);
            long totalComm = ruleCommission + overrideTotal;
            long adjust = adjustmentsByUser.getOrDefault(u.getId(), 0L);
            long payable = Math.max(0L, totalComm + adjust);
            long paid = paymentsByUser.getOrDefault(u.getId(), 0L);

            lines.add(new ComputedLine(u, lvl, matchedRule, closedCount, closedCount, netRevenue, pct, totalComm, adjust, payable, paid));
        }
        return lines;
    }

    private List<Map<String, Object>> computePreviewLines(PayrollPeriodEntity period) {
        return computePreviewEntities(period).stream().map(c -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("user_id", c.user.getId());
            m.put("user_code", c.user.getUserCode());
            m.put("name", c.user.getFullName());
            m.put("role", c.user.getRole());
            m.put("level_code", c.level.getCode());
            m.put("level_name", c.level.getName());
            m.put("successful_visits", c.successfulVisits);
            m.put("closed_deals", c.closedDeals);
            m.put("revenue", c.netRevenue);
            m.put("pct", c.appliedPct);
            m.put("commission", c.calculatedCommission);
            m.put("adjust", c.adjustmentAmount);
            m.put("payable", c.totalPayable);
            m.put("paid", c.paidAmount);
            return m;
        }).toList();
    }

    private List<Map<String, Object>> snapshotLines(PayrollPeriodEntity period) {
        Map<UUID, UserEntity> users = new HashMap<>();
        userRepo.findAll().forEach(u -> users.put(u.getId(), u));
        Map<UUID, CommissionLevelEntity> levels = new HashMap<>();
        levelRepo.findAll().forEach(l -> levels.put(l.getId(), l));
        Map<UUID, Long> paymentsByUser = new HashMap<>();
        for (PayrollPaymentEntity p : paymentRepo.findByPeriodIdAndVoidedAtIsNull(period.getId())) {
            paymentsByUser.merge(p.getUserId(), p.getAmount(), Long::sum);
        }

        return snapshotRepo.findByPeriodId(period.getId()).stream().map(s -> {
            UserEntity u = users.get(s.getUserId());
            CommissionLevelEntity lvl = levels.get(s.getLevelId());
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("user_id", s.getUserId());
            m.put("user_code", u != null ? u.getUserCode() : "");
            m.put("name", u != null ? u.getFullName() : "—");
            m.put("role", u != null ? u.getRole() : "");
            m.put("level_code", lvl != null ? lvl.getCode() : "");
            m.put("level_name", lvl != null ? lvl.getName() : "");
            m.put("successful_visits", s.getSuccessfulVisitsCount());
            m.put("closed_deals", s.getClosedDealsCount());
            m.put("revenue", s.getNetRevenue());
            m.put("pct", s.getAppliedPct());
            m.put("commission", s.getCalculatedCommission());
            m.put("adjust", s.getAdjustmentAmount());
            m.put("payable", s.getTotalPayable());
            m.put("paid", paymentsByUser.getOrDefault(s.getUserId(), 0L));
            return m;
        }).toList();
    }

    private Map<String, Object> toDepositRow(DepositEntity d, VisitEntity v, Map<UUID, RoomEntity> rooms,
                                             Map<UUID, CustomerEntity> customers, Map<UUID, UserEntity> users) {
        RoomEntity r = v != null ? rooms.get(v.getRoomId()) : null;
        CustomerEntity c = v != null ? customers.get(v.getCustomerId()) : null;
        UserEntity saler = v != null && v.getSalerId() != null ? users.get(v.getSalerId()) : null;
        UserEntity ctv = v != null && v.getCtvId() != null ? users.get(v.getCtvId()) : null;
        UserEntity sub = users.get(d.getSubmittedBy());

        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", d.getId());
        m.put("code", d.getDepositCode());
        m.put("status", d.getStatus());
        m.put("deal_date", d.getDealDate());
        m.put("room_label", r != null ? ((r.getRoomCode() != null ? r.getRoomCode() + " · " : "") + r.getRoomName()) : "—");
        m.put("customer_name", c != null ? c.getFullName() : "—");
        m.put("customer_phone", c != null ? c.getPhone() : "—");
        m.put("rent", d.getRentPrice());
        m.put("deposit", d.getDepositAmount());
        m.put("gross", d.getLandlordCommissionGross());
        m.put("net", Math.max(0L, d.getLandlordCommissionGross() - d.getCustomerSupportCost()));
        m.put("payroll_eligible", d.isPayrollEligible());
        m.put("admin_commission_override", d.getAdminCommissionOverride());
        m.put("saler", saler != null ? saler.getFullName() : null);
        m.put("ctv", ctv != null ? ctv.getFullName() : null);
        m.put("created_by", sub != null ? sub.getFullName() : null);
        return m;
    }

    private String reqText(Object raw, String msg) {
        String s = trimOrNull(raw);
        if (s == null) throw ApiException.badRequest("invalid", msg);
        return s;
    }

    private String trimOrNull(Object raw) {
        if (raw == null) return null;
        String s = String.valueOf(raw).trim();
        return s.isEmpty() ? null : s;
    }
}

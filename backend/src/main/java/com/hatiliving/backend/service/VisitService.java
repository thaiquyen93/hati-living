package com.hatiliving.backend.service;

import com.hatiliving.backend.config.ApiException;
import com.hatiliving.backend.entity.*;
import com.hatiliving.backend.repository.*;
import com.hatiliving.backend.security.HatiPrincipal;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.*;

@Service
public class VisitService {
    private static final DateTimeFormatter VN_FMT = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm")
            .withZone(ZoneId.of("Asia/Ho_Chi_Minh"));

    private final VisitRepository visitRepo;
    private final RoomRepository roomRepo;
    private final BuildingRepository buildingRepo;
    private final CustomerRepository customerRepo;
    private final DepositRepository depositRepo;
    private final UserRepository userRepo;
    private final TelegramOutboxRepository outboxRepo;
    private final NotificationRepository notifRepo;

    public VisitService(VisitRepository visitRepo, RoomRepository roomRepo, BuildingRepository buildingRepo,
                        CustomerRepository customerRepo, DepositRepository depositRepo,
                        UserRepository userRepo, TelegramOutboxRepository outboxRepo,
                        NotificationRepository notifRepo) {
        this.visitRepo = visitRepo;
        this.roomRepo = roomRepo;
        this.buildingRepo = buildingRepo;
        this.customerRepo = customerRepo;
        this.depositRepo = depositRepo;
        this.userRepo = userRepo;
        this.outboxRepo = outboxRepo;
        this.notifRepo = notifRepo;
    }

    public Map<String, Object> listVisits(HatiPrincipal actor) {
        List<VisitEntity> all = switch (actor.role()) {
            case "admin" -> visitRepo.findAllByOrderByScheduledAtDesc();
            case "ctv" -> visitRepo.findByCtvIdOrderByScheduledAtDesc(actor.userId());
            default -> visitRepo.findBySalerIdOrStatusOrderByScheduledAtDesc(actor.userId(), "pending_claim");
        };

        Map<UUID, RoomEntity> rooms = new HashMap<>();
        roomRepo.findAll().forEach(r -> rooms.put(r.getId(), r));
        Map<UUID, BuildingEntity> buildings = new HashMap<>();
        buildingRepo.findAll().forEach(b -> buildings.put(b.getId(), b));
        Map<UUID, CustomerEntity> customers = new HashMap<>();
        customerRepo.findAll().forEach(c -> customers.put(c.getId(), c));
        Map<UUID, UserEntity> users = new HashMap<>();
        userRepo.findAll().forEach(u -> users.put(u.getId(), u));
        Map<UUID, DepositEntity> depositByVisit = new HashMap<>();
        depositRepo.findAll().forEach(d -> depositByVisit.put(d.getVisitId(), d));
        Map<UUID, TelegramOutboxEntity> outboxByVisit = new HashMap<>();
        List<Long> visitOutboxIds = new ArrayList<>();
        if (!all.isEmpty()) {
            for (TelegramOutboxEntity o : outboxRepo.findByVisitIdIn(all.stream().map(VisitEntity::getId).toList())) {
                outboxByVisit.put(o.getVisitId(), o);
                visitOutboxIds.add(o.getId());
            }
        }

        List<Map<String, Object>> visitRows = all.stream().map(v -> {
            RoomEntity r = rooms.get(v.getRoomId());
            BuildingEntity b = r != null ? buildings.get(r.getBuildingId()) : null;
            CustomerEntity c = customers.get(v.getCustomerId());
            UserEntity ctv = v.getCtvId() != null ? users.get(v.getCtvId()) : null;
            UserEntity saler = v.getSalerId() != null ? users.get(v.getSalerId()) : null;
            DepositEntity dep = depositByVisit.get(v.getId());
            TelegramOutboxEntity outbox = outboxByVisit.get(v.getId());

            boolean isMine = actor.userId().equals(v.getCtvId()) || actor.userId().equals(v.getSalerId());
            boolean canSeePhone = actor.isAdmin() || isMine || ("saler".equals(actor.role()) && "pending_claim".equals(v.getStatus()));
            String phone = c == null ? null : (canSeePhone ? c.getPhone() : maskPhone(c.getPhone()));

            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", v.getId());
            m.put("visit_code", v.getVisitCode());
            m.put("rev", v.getRev());
            m.put("starts", v.getScheduledAt());
            m.put("room_id", v.getRoomId());
            m.put("room", r != null ? ((r.getRoomCode() != null ? r.getRoomCode() + " · " : "") + r.getRoomName()) : "—");
            if (b != null && !actor.isCtv()) {
                m.put("real_address", b.getRealAddress());
            }
            m.put("status", v.getStatus());
            m.put("visit_source", v.getVisitSource());
            m.put("ctv_id", v.getCtvId());
            m.put("ctv_name", ctv != null ? ctv.getFullName() : null);
            m.put("ctv_code", ctv != null ? ctv.getUserCode() : null);
            m.put("saler_id", v.getSalerId());
            m.put("saler_name", saler != null ? saler.getFullName() : null);
            m.put("saler_code", saler != null ? saler.getUserCode() : null);
            m.put("owner", saler != null ? saler.getFullName() : "Chờ Saler nhận");
            m.put("sponsor", ctv != null ? ctv.getFullName() : null);
            m.put("mine", isMine);
            m.put("cancelled", "cancelled".equals(v.getStatus()));
            m.put("delivery", outbox != null ? outbox.getState() : "pending");
            m.put("customer", c != null ? c.getFullName() : null);
            m.put("phone", phone);
            m.put("note", v.getCustomerNote());
            m.put("outcome_note", v.getOutcomeNote());
            m.put("deposit_id", dep != null ? dep.getId() : null);
            m.put("deposit_status", dep != null ? dep.getStatus() : null);
            return m;
        }).toList();

        List<Map<String, Object>> people = userRepo.findByRoleInAndActiveTrueOrderByFullNameAsc(List.of("saler", "ctv"))
                .stream().map(u -> Map.<String, Object>of(
                        "id", u.getId(),
                        "name", u.getFullName(),
                        "code", u.getUserCode(),
                        "role", u.getRole(),
                        "active", u.isActive()
                )).toList();

        long pendingClaim = all.stream().filter(v -> "pending_claim".equals(v.getStatus())).count();
        long claimed = all.stream().filter(v -> "claimed".equals(v.getStatus())).count();
        long closed = all.stream().filter(v -> "closed".equals(v.getStatus())).count();
        long noDeal = all.stream().filter(v -> "visited_no_deal".equals(v.getStatus())).count();

        return Map.of(
                "role", actor.role(),
                "name", actor.fullName(),
                "code", actor.userCode(),
                "people", people,
                "visits", visitRows,
                "total", visitRows.size(),
                "stats", Map.of(
                        "pending_claim", pendingClaim,
                        "claimed", claimed,
                        "closed", closed,
                        "no_deal", noDeal
                )
        );
    }

    @Transactional
    public Map<String, Object> createVisit(HatiPrincipal actor, UUID roomId, String customerName,
                                           String customerPhone, OffsetDateTime scheduledAt, String note) {
        RoomEntity room = roomRepo.findById(roomId).filter(r -> r.getDeletedAt() == null)
                .orElseThrow(() -> ApiException.badRequest("invalid_room", "Phòng không tồn tại."));
        if (!"approved".equals(room.getApprovalStatus()) || !"available".equals(room.getStatus())) {
            throw ApiException.badRequest("room_unavailable", "Phòng hiện không trống hoặc chưa được duyệt.");
        }
        String cleanName = customerName == null ? "" : customerName.trim().replaceAll("\\s+", " ");
        String cleanPhone = normalizePhone(customerPhone);
        if (cleanName.isEmpty() || cleanPhone == null) {
            throw ApiException.badRequest("invalid", "Nhập tên khách và số điện thoại hợp lệ.");
        }
        if (scheduledAt == null || scheduledAt.isBefore(OffsetDateTime.now().minusMinutes(5))) {
            throw ApiException.badRequest("invalid", "Thời gian dẫn khách phải ở tương lai.");
        }

        CustomerEntity customer = customerRepo.findByPhone(cleanPhone).orElseGet(CustomerEntity::new);
        customer.setFullName(cleanName);
        customer.setPhone(cleanPhone);
        if (customer.getCreatedBy() == null) customer.setCreatedBy(actor.userId());
        customer = customerRepo.save(customer);

        VisitEntity v = new VisitEntity();
        v.setVisitCode("LD-" + String.format("%08d", visitRepo.count() + 10));
        v.setRoomId(roomId);
        v.setCustomerId(customer.getId());
        v.setScheduledAt(scheduledAt);
        v.setCustomerNote(note != null && !note.isBlank() ? note.trim() : null);

        if (actor.isCtv()) {
            v.setVisitSource("ctv_referral");
            v.setCtvId(actor.userId());
            v.setSalerId(null);
            v.setStatus("pending_claim");
        } else {
            v.setVisitSource("saler_direct");
            v.setCtvId(null);
            v.setSalerId(actor.userId());
            v.setClaimedAt(OffsetDateTime.now());
            v.setStatus("claimed");
        }
        v = visitRepo.save(v);

        BuildingEntity building = buildingRepo.findById(room.getBuildingId()).orElse(null);
        if (actor.isCtv()) {
            String notice = String.join("\n",
                    "🔔 HATI · TICKET BÁO DẪN MỚI (" + v.getVisitCode() + ")",
                    "🏠 Phòng: " + room.getRoomCode() + " - " + room.getRoomName(),
                    building != null ? ("📍 Khu vực: " + building.getStreet() + ", " + building.getWard() + ", " + building.getDistrict()) : "",
                    "⏰ Giờ xem: " + VN_FMT.format(v.getScheduledAt()),
                    "👤 Khách: " + customer.getFullName() + " · " + customer.getPhone(),
                    "🤝 CTV: " + actor.fullName() + " (" + actor.userCode() + ")",
                    v.getCustomerNote() != null ? ("📝 Ghi chú: " + v.getCustomerNote()) : "",
                    "👉 Saler mở web bấm 'Xác nhận nhận dẫn' để tiếp nhận ticket."
            ).replaceAll("\n+", "\n").trim();

            TelegramOutboxEntity outbox = new TelegramOutboxEntity();
            outbox.setKind("visit_ticket");
            outbox.setVisitId(v.getId());
            outbox.setNotice(notice);
            outbox.setState("pending");
            outboxRepo.save(outbox);
        }

        return Map.of("id", v.getId(), "visit_code", v.getVisitCode(), "status", v.getStatus());
    }

    @Transactional
    public Map<String, Object> claimVisit(HatiPrincipal actor, UUID visitId) {
        if (!actor.isSaler() && !actor.isAdmin()) {
            throw ApiException.forbidden("forbidden", "Chỉ Saler hoặc Admin được nhận dẫn khách.");
        }
        // Atomic pessimistic row lock prevents two Salers claiming the same ticket concurrently
        VisitEntity v = visitRepo.findByIdForUpdate(visitId)
                .orElseThrow(() -> ApiException.notFound("not_found", "Không tìm thấy lịch dẫn."));
        if (!"pending_claim".equals(v.getStatus()) || v.getSalerId() != null) {
            throw ApiException.conflict("already_claimed", "Ticket này vừa được Saler khác nhận dẫn trước đó.");
        }

        v.setSalerId(actor.userId());
        v.setClaimedAt(OffsetDateTime.now());
        v.setStatus("claimed");
        v.setRev(v.getRev() + 1);
        visitRepo.save(v);

        if (v.getCtvId() != null) {
            NotificationEntity notif = new NotificationEntity();
            notif.setUserId(v.getCtvId());
            notif.setEventKey("visit_claimed_" + v.getId());
            notif.setTitle("Saler đã nhận dẫn " + v.getVisitCode());
            notif.setBody(actor.fullName() + " đã nhận dẫn khách lịch " + v.getVisitCode());
            notif.setHref("/visits?ticket=" + v.getId());
            notifRepo.save(notif);
        }

        TelegramOutboxEntity outbox = new TelegramOutboxEntity();
        outbox.setKind("visit_update");
        outbox.setVisitId(v.getId());
        outbox.setNotice("✅ Ticket " + v.getVisitCode() + " đã được Saler " + actor.fullName() + " (" + actor.userCode() + ") xác nhận nhận dẫn.");
        outbox.setState("pending");
        outboxRepo.save(outbox);

        return Map.of("ok", true, "status", v.getStatus(), "saler_id", v.getSalerId());
    }

    @Transactional
    public Map<String, Object> recordOutcome(HatiPrincipal actor, UUID visitId, String outcome, String note) {
        if (!"visited_no_deal".equals(outcome) && !"cancelled".equals(outcome)) {
            throw ApiException.badRequest("invalid_outcome", "Kết quả phải là visited_no_deal hoặc cancelled.");
        }
        VisitEntity v = visitRepo.findByIdForUpdate(visitId)
                .orElseThrow(() -> ApiException.notFound("not_found", "Không tìm thấy lịch dẫn."));
        boolean allowed = actor.isAdmin()
                || (actor.isSaler() && actor.userId().equals(v.getSalerId()))
                || (actor.isCtv() && "cancelled".equals(outcome) && actor.userId().equals(v.getCtvId()) && "pending_claim".equals(v.getStatus()));
        if (!allowed) throw ApiException.forbidden("forbidden", "Bạn không có quyền cập nhật lịch dẫn này.");
        if ("closed".equals(v.getStatus())) {
            throw ApiException.badRequest("bad_status", "Lịch đã chốt thành công không thể đổi sang trạng thái này.");
        }

        v.setStatus(outcome);
        if ("visited_no_deal".equals(outcome)) {
            v.setVisitedAt(OffsetDateTime.now());
            v.setOutcomeNote(note != null ? note.trim() : "Đã dẫn khách nhưng chưa chốt");
        } else {
            v.setCancelledBy(actor.userId());
            v.setCancelledReason(note != null ? note.trim() : "Đã hủy lịch dẫn");
        }
        v.setRev(v.getRev() + 1);
        visitRepo.save(v);

        return Map.of("ok", true, "status", v.getStatus());
    }

    @Transactional
    public Map<String, Object> reassignSaler(HatiPrincipal admin, UUID visitId, UUID salerId) {
        if (!admin.isAdmin()) throw ApiException.forbidden("forbidden", "Chỉ Admin được điều phối Saler.");
        VisitEntity v = visitRepo.findByIdForUpdate(visitId)
                .orElseThrow(() -> ApiException.notFound("not_found", "Không tìm thấy lịch dẫn."));
        UserEntity saler = userRepo.findById(salerId)
                .filter(u -> u.isActive() && ("saler".equals(u.getRole()) || "admin".equals(u.getRole())))
                .orElseThrow(() -> ApiException.badRequest("invalid_saler", "Saler không hợp lệ hoặc đang ngừng hoạt động."));

        v.setSalerId(saler.getId());
        if ("pending_claim".equals(v.getStatus())) {
            v.setStatus("claimed");
            v.setClaimedAt(OffsetDateTime.now());
        }
        v.setRev(v.getRev() + 1);
        visitRepo.save(v);
        return Map.of("ok", true, "saler_id", saler.getId(), "status", v.getStatus());
    }

    public static String normalizePhone(String raw) {
        if (raw == null) return null;
        String clean = raw.replaceAll("[\\s().-]", "");
        if (clean.startsWith("0") && clean.matches("^0[0-9]{8,10}$")) return clean;
        if (clean.startsWith("+") && clean.matches("^\\+[1-9][0-9]{6,14}$")) return clean;
        return null;
    }

    private String maskPhone(String phone) {
        if (phone == null || phone.length() < 6) return "***";
        return phone.substring(0, 3) + "****" + phone.substring(phone.length() - 3);
    }
}

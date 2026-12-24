package com.hatiliving.backend.service;

import com.hatiliving.backend.config.ApiException;
import com.hatiliving.backend.entity.*;
import com.hatiliving.backend.repository.*;
import com.hatiliving.backend.security.HatiPrincipal;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.stream.Stream;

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
    private final RealtimeNotificationService realtimeNotif;
    private final TelegramTemplateService templateService;
    private final ApplicationEventPublisher events;

    public VisitService(VisitRepository visitRepo, RoomRepository roomRepo, BuildingRepository buildingRepo,
                        CustomerRepository customerRepo, DepositRepository depositRepo,
                        UserRepository userRepo, TelegramOutboxRepository outboxRepo,
                        NotificationRepository notifRepo, RealtimeNotificationService realtimeNotif,
                        TelegramTemplateService templateService, ApplicationEventPublisher events) {
        this.visitRepo = visitRepo;
        this.roomRepo = roomRepo;
        this.buildingRepo = buildingRepo;
        this.customerRepo = customerRepo;
        this.depositRepo = depositRepo;
        this.userRepo = userRepo;
        this.outboxRepo = outboxRepo;
        this.notifRepo = notifRepo;
        this.realtimeNotif = realtimeNotif;
        this.templateService = templateService;
        this.events = events;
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
            UserEntity canceller = v.getCancelledBy() != null ? users.get(v.getCancelledBy()) : null;
            DepositEntity dep = depositByVisit.get(v.getId());
            TelegramOutboxEntity outbox = outboxByVisit.get(v.getId());

            boolean isAcceptedSaler = actor.isSaler() && actor.userId().equals(v.getSalerId())
                    && !"pending_claim".equals(v.getStatus()) && !"cancelled".equals(v.getStatus());
            boolean isMine = actor.userId().equals(v.getCtvId()) || actor.userId().equals(v.getSalerId());
            boolean canSeeRealAddress = actor.isAdmin() || isAcceptedSaler;
            boolean canSeePhone = actor.isAdmin() || isAcceptedSaler || (actor.isCtv() && actor.userId().equals(v.getCtvId()));
            String phone = c == null ? null : (canSeePhone ? c.getPhone() : maskPhone(c.getPhone()));
            String publicAddress = formatPublicAddress(b);

            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", v.getId());
            m.put("visit_code", v.getVisitCode());
            m.put("rev", v.getRev());
            m.put("starts", v.getScheduledAt());
            m.put("room_id", v.getRoomId());
            m.put("room_code", r != null ? r.getRoomCode() : null);
            m.put("room_name", r != null ? r.getRoomName() : null);
            m.put("room_price", r != null ? (r.getDiscountPrice() != null ? r.getDiscountPrice() : r.getPrice()) : null);
            m.put("room_list_price", r != null ? r.getPrice() : null);
            m.put("room", r != null ? ((r.getRoomCode() != null ? r.getRoomCode() + " · " : "") + r.getRoomName()) : "—");
            m.put("public_address", publicAddress);
            if (canSeeRealAddress && b != null) {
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
            m.put("cancelled_reason", v.getCancelledReason());
            m.put("cancelled_by", v.getCancelledBy());
            m.put("cancelled_by_name", canceller != null ? canceller.getFullName() : null);
            m.put("cancelled_by_role", canceller != null ? canceller.getRole() : null);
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
        long cancelledCount = all.stream().filter(v -> "cancelled".equals(v.getStatus())).count();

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
                        "no_deal", noDeal,
                        "cancelled", cancelledCount
                )
        );
    }

    @Transactional
    public Map<String, Object> createVisit(HatiPrincipal actor, UUID roomId, String customerName,
                                           String customerPhone, OffsetDateTime scheduledAt, String note) {
        return createVisit(actor, roomId, customerName, customerPhone, scheduledAt, note, null);
    }

    @Transactional
    public Map<String, Object> createVisit(HatiPrincipal actor, UUID roomId, String customerName,
                                           String customerPhone, OffsetDateTime scheduledAt, String note, Boolean claimSelf) {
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
        } else if (actor.isSaler() && !Boolean.FALSE.equals(claimSelf)) {
            v.setVisitSource("saler_direct");
            v.setCtvId(null);
            v.setSalerId(actor.userId());
            v.setClaimedAt(OffsetDateTime.now());
            v.setStatus("claimed");
        } else {
            // Admin-created leads (and Saler leads posted to the open queue) stay pending until a Saler claims
            v.setVisitSource("saler_direct");
            v.setCtvId(null);
            v.setSalerId(null);
            v.setStatus("pending_claim");
        }
        v = visitRepo.save(v);

        BuildingEntity building = buildingRepo.findById(room.getBuildingId()).orElse(null);
        dispatchVisitNotificationAndTicket(
                v,
                room,
                building,
                customer,
                actor.userId(),
                actor.isCtv() ? "CTV" : (actor.isAdmin() ? "Admin" : "Saler"),
                actor.fullName(),
                actor.userCode(),
                "visit_ticket_" + v.getId(),
                "Ticket báo dẫn mới: " + v.getVisitCode(),
                "pending_claim".equals(v.getStatus())
        );

        return Map.of("id", v.getId(), "visit_code", v.getVisitCode(), "status", v.getStatus());
    }

    private void dispatchVisitNotificationAndTicket(VisitEntity v, RoomEntity room, BuildingEntity building,
                                                    CustomerEntity customer, UUID creatorId, String actorRoleLabel,
                                                    String actorName, String actorCode, String eventKeyPrefix,
                                                    String title, boolean isPending) {
        String roomLabel = (room.getRoomCode() != null ? room.getRoomCode() + " - " : "") + room.getRoomName();
        String publicAddress = formatPublicAddress(building);
        String timeText = VN_FMT.format(v.getScheduledAt());
        String statusText = isPending ? "Còn trống · Chờ Saler nhận dẫn" : "Saler đã tiếp nhận dẫn";

        // Public address only in the broadcast notification (real address & sensitive phone unlock on accept)
        String staffBody = roomLabel
                + (!publicAddress.isEmpty() ? " · Địa chỉ public: " + publicAddress : "")
                + " · Giờ xem: " + timeText
                + " · Khách: " + customer.getFullName()
                + " · " + actorRoleLabel + ": " + actorName
                + " · Trạng thái: " + statusText
                + (v.getCustomerNote() != null ? " · Ghi chú: " + v.getCustomerNote() : "");
        String ctvBody = roomLabel
                + (!publicAddress.isEmpty() ? " · Địa chỉ public: " + publicAddress : "")
                + " · Giờ xem: " + timeText
                + " · " + actorRoleLabel + ": " + actorName
                + " · " + statusText;

        realtimeNotif.notifyAllActiveRoles(
                eventKeyPrefix,
                creatorId,
                title,
                staffBody,
                ctvBody,
                "/visits?ticket=" + v.getId(),
                "visit_ticket"
        );

        Map<String, String> ticketVars = new LinkedHashMap<>();
        ticketVars.put("visit_code", v.getVisitCode());
        ticketVars.put("room", roomLabel);
        ticketVars.put("area", publicAddress);
        ticketVars.put("scheduled_at", timeText);
        ticketVars.put("customer_name", customer.getFullName());
        ticketVars.put("customer_phone", isPending ? maskPhone(customer.getPhone()) : customer.getPhone());
        ticketVars.put("actor_role", actorRoleLabel);
        ticketVars.put("actor_name", actorName);
        ticketVars.put("actor_code", actorCode);
        ticketVars.put("note", v.getCustomerNote() != null ? v.getCustomerNote() : "");
        ticketVars.put("action_hint", isPending
                ? "👉 Saler bấm 'Nhận dẫn' trên thông báo web hoặc thả ❤️ vào tin nhắn này để nhận ticket và xem địa chỉ thực tế."
                : "📌 Trạng thái: " + statusText);
        String notice = templateService.render("visit_ticket", ticketVars);

        TelegramOutboxEntity outbox = new TelegramOutboxEntity();
        outbox.setKind("visit_ticket");
        outbox.setVisitId(v.getId());
        outbox.setNotice(notice);
        outbox.setState("pending");
        outboxRepo.save(outbox);
        events.publishEvent(new TelegramEvents.OutboxQueuedEvent(v.getId()));
    }

    @Transactional
    public Map<String, Object> claimVisit(HatiPrincipal actor, UUID visitId) {
        return claimVisitInternal(actor.userId(), actor.role(), actor.fullName(), actor.userCode(), visitId, "web");
    }

    @Transactional
    public Map<String, Object> claimVisitFromTelegram(UserEntity user, UUID visitId) {
        return claimVisitInternal(user.getId(), user.getRole(), user.getFullName(), user.getUserCode(), visitId, "telegram");
    }

    private Map<String, Object> claimVisitInternal(UUID userId, String role, String fullName, String userCode,
                                                     UUID visitId, String channel) {
        if (!"saler".equals(role) && !"admin".equals(role)) {
            throw ApiException.forbidden("forbidden", "Chỉ Saler hoặc Admin được nhận dẫn khách.");
        }
        // Atomic pessimistic row lock prevents concurrent claims between web UI and Telegram ❤️
        VisitEntity v = visitRepo.findByIdForUpdate(visitId)
                .orElseThrow(() -> ApiException.notFound("not_found", "Không tìm thấy lịch dẫn."));
        if (!"pending_claim".equals(v.getStatus()) || v.getSalerId() != null) {
            String ownerName = v.getSalerId() != null
                    ? userRepo.findById(v.getSalerId()).map(UserEntity::getFullName).orElse("Saler khác")
                    : "Saler khác";
            throw ApiException.conflict("already_claimed",
                    "Ticket " + v.getVisitCode() + " vừa được " + ownerName + " nhận dẫn trước đó.");
        }

        v.setSalerId(userId);
        v.setClaimedAt(OffsetDateTime.now());
        v.setStatus("claimed");
        v.setRev(v.getRev() + 1);
        visitRepo.save(v);

        if (v.getCtvId() != null) {
            realtimeNotif.notifyAndPush(
                    v.getCtvId(),
                    "visit_claimed_" + v.getId(),
                    "Saler đã nhận dẫn " + v.getVisitCode(),
                    fullName + " đã nhận dẫn khách lịch " + v.getVisitCode() + ("telegram".equals(channel) ? " (qua Telegram)" : ""),
                    "/visits?ticket=" + v.getId(),
                    "visit_claimed"
            );
        }

        Map<String, Object> visitSync = new LinkedHashMap<>();
        visitSync.put("visit_id", v.getId().toString());
        visitSync.put("visit_code", v.getVisitCode());
        visitSync.put("status", v.getStatus());
        visitSync.put("saler_id", userId.toString());
        visitSync.put("saler_name", fullName);
        visitSync.put("saler_code", userCode);
        visitSync.put("channel", channel);
        realtimeNotif.pushEventToAllConnected("visit_updated", visitSync);

        String channelLabel = "telegram".equals(channel) ? "qua ❤️ Telegram" : "qua Website";
        String claimedLine = templateService.render("visit_claimed_append", Map.of(
                "visit_code", v.getVisitCode(),
                "saler_name", fullName,
                "saler_code", userCode,
                "channel_label", channelLabel
        ));
        Optional<TelegramOutboxEntity> ticketOpt = outboxRepo.findTopByVisitIdAndKindOrderByIdDesc(v.getId(), "visit_ticket");
        if (ticketOpt.isEmpty() || "failed".equals(ticketOpt.get().getState())) {
            Map<String, String> updateVars = Map.of(
                    "visit_code", v.getVisitCode(),
                    "saler_name", fullName,
                    "saler_code", userCode,
                    "channel_label", channelLabel
            );
            TelegramOutboxEntity outbox = new TelegramOutboxEntity();
            outbox.setKind("visit_update");
            outbox.setVisitId(v.getId());
            outbox.setNotice(templateService.render("visit_update", updateVars));
            outbox.setState("pending");
            outboxRepo.save(outbox);
            events.publishEvent(new TelegramEvents.OutboxQueuedEvent(v.getId()));
        } else if ("pending".equals(ticketOpt.get().getState())) {
            TelegramOutboxEntity pendingTicket = ticketOpt.get();
            pendingTicket.setNotice(TelegramOutboxWorker.mergeClaimedNotice(pendingTicket.getNotice(), claimedLine));
            outboxRepo.save(pendingTicket);
            events.publishEvent(new TelegramEvents.OutboxQueuedEvent(v.getId()));
        } else {
            events.publishEvent(new TelegramEvents.VisitClaimedEvent(v.getId(), v.getVisitCode(), fullName, userCode, channel));
        }

        RoomEntity room = roomRepo.findById(v.getRoomId()).orElse(null);
        BuildingEntity building = room != null ? buildingRepo.findById(room.getBuildingId()).orElse(null) : null;
        CustomerEntity customer = customerRepo.findById(v.getCustomerId()).orElse(null);
        Map<String, Object> details = buildAcceptedVisitDetails(v, room, building, customer);

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("ok", true);
        result.put("status", v.getStatus());
        result.put("visit_code", v.getVisitCode());
        result.put("saler_id", v.getSalerId());
        result.put("saler_name", fullName);
        result.put("visit_details", details);
        return result;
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

        String reason = note != null ? note.trim() : "";
        if ("visited_no_deal".equals(outcome)) {
            if (reason.isEmpty()) {
                throw ApiException.badRequest("missing_reason", "Vui lòng nhập lý do khách chưa chốt.");
            }
            v.setStatus("visited_no_deal");
            v.setVisitedAt(OffsetDateTime.now());
            v.setOutcomeNote(reason);
            v.setRev(v.getRev() + 1);
            visitRepo.save(v);

            realtimeNotif.notifyAdmins(
                    "visit_no_deal_" + v.getId() + "_r" + v.getRev(),
                    "Khách chưa chốt: " + v.getVisitCode(),
                    actor.fullName() + " báo chưa chốt lịch " + v.getVisitCode() + " · Lý do: " + reason,
                    "/visits?ticket=" + v.getId(),
                    "visit_no_deal"
            );
        } else {
            if (reason.isEmpty()) {
                throw ApiException.badRequest("missing_reason", "Vui lòng nhập lý do hủy lịch dẫn.");
            }
            v.setStatus("cancelled");
            v.setCancelledBy(actor.userId());
            v.setCancelledReason(reason);
            v.setRev(v.getRev() + 1);
            visitRepo.save(v);

            realtimeNotif.notifyAdmins(
                    "visit_cancelled_" + v.getId() + "_r" + v.getRev(),
                    "Lịch dẫn bị hủy: " + v.getVisitCode(),
                    actor.fullName() + " đã hủy lịch " + v.getVisitCode() + " · Lý do: " + reason,
                    "/visits?ticket=" + v.getId(),
                    "visit_cancelled"
            );
        }

        realtimeNotif.pushEventToAllConnected("visit_updated", Map.of(
                "visit_id", v.getId().toString(),
                "visit_code", v.getVisitCode(),
                "status", v.getStatus()
        ));

        return Map.of("ok", true, "status", v.getStatus());
    }

    @Transactional
    public Map<String, Object> renewVisit(HatiPrincipal admin, UUID visitId, OffsetDateTime newScheduledAt) {
        if (!admin.isAdmin()) throw ApiException.forbidden("forbidden", "Chỉ Admin được renew lịch dẫn.");
        VisitEntity v = visitRepo.findByIdForUpdate(visitId)
                .orElseThrow(() -> ApiException.notFound("not_found", "Không tìm thấy lịch dẫn."));
        if (!"cancelled".equals(v.getStatus())) {
            throw ApiException.badRequest("bad_status", "Chỉ có thể renew lại các lịch dẫn đã hủy.");
        }
        RoomEntity room = roomRepo.findById(v.getRoomId()).filter(r -> r.getDeletedAt() == null)
                .orElseThrow(() -> ApiException.badRequest("invalid_room", "Phòng không còn tồn tại."));
        if (!"approved".equals(room.getApprovalStatus()) || !"available".equals(room.getStatus())) {
            throw ApiException.badRequest("room_unavailable", "Phòng hiện không trống hoặc chưa được duyệt.");
        }

        OffsetDateTime nextSchedule = newScheduledAt != null ? newScheduledAt : v.getScheduledAt();
        if (visitRepo.existsByRoomIdAndCustomerIdAndScheduledAtAndStatusNotAndIdNot(
                v.getRoomId(), v.getCustomerId(), nextSchedule, "cancelled", v.getId())) {
            throw ApiException.conflict("duplicate_visit", "Đã có lịch dẫn đang hoạt động trùng phòng, khách và giờ hẹn này.");
        }

        v.setScheduledAt(nextSchedule);
        v.setStatus("pending_claim");
        v.setSalerId(null);
        v.setClaimedAt(null);
        v.setCancelledBy(null);
        v.setCancelledReason(null);
        v.setOutcomeNote(null);
        v.setRev(v.getRev() + 1);
        v = visitRepo.save(v);

        BuildingEntity building = buildingRepo.findById(room.getBuildingId()).orElse(null);
        CustomerEntity customer = customerRepo.findById(v.getCustomerId()).orElse(null);
        if (customer != null) {
            UserEntity creator = v.getCtvId() != null ? userRepo.findById(v.getCtvId()).orElse(null) : null;
            String actorRoleLabel = creator != null ? "CTV" : "Admin";
            String actorName = creator != null ? creator.getFullName() : admin.fullName();
            String actorCode = creator != null ? creator.getUserCode() : admin.userCode();
            UUID creatorId = creator != null ? creator.getId() : admin.userId();
            dispatchVisitNotificationAndTicket(
                    v,
                    room,
                    building,
                    customer,
                    creatorId,
                    actorRoleLabel,
                    actorName,
                    actorCode,
                    "visit_renew_" + v.getId() + "_r" + v.getRev(),
                    "Làm mới lịch báo dẫn: " + v.getVisitCode(),
                    true
            );
        }

        realtimeNotif.pushEventToAllConnected("visit_updated", Map.of(
                "visit_id", v.getId().toString(),
                "visit_code", v.getVisitCode(),
                "status", v.getStatus()
        ));

        return Map.of("ok", true, "id", v.getId(), "visit_code", v.getVisitCode(), "status", v.getStatus());
    }

    @Transactional
    public Map<String, Object> deleteVisit(HatiPrincipal admin, UUID visitId) {
        if (!admin.isAdmin()) throw ApiException.forbidden("forbidden", "Chỉ Admin được xóa lịch dẫn.");
        VisitEntity v = visitRepo.findByIdForUpdate(visitId)
                .orElseThrow(() -> ApiException.notFound("not_found", "Không tìm thấy lịch dẫn."));
        if ("closed".equals(v.getStatus()) || depositRepo.findByVisitId(visitId).isPresent()) {
            throw ApiException.badRequest("has_deposit", "Lịch dẫn đã gắn phiếu đặt cọc, không thể xóa.");
        }
        String code = v.getVisitCode();
        notifRepo.deleteByTicketVisitId(visitId.toString());
        visitRepo.delete(v);
        realtimeNotif.pushEventToAllConnected("visit_updated", Map.of(
                "visit_id", visitId.toString(),
                "visit_code", code,
                "status", "deleted"
        ));
        return Map.of("ok", true, "deleted", true);
    }

    @Transactional
    public Map<String, Object> reassignSaler(HatiPrincipal admin, UUID visitId, UUID salerId) {
        if (!admin.isAdmin()) throw ApiException.forbidden("forbidden", "Chỉ Admin được điều phối Saler.");
        VisitEntity v = visitRepo.findByIdForUpdate(visitId)
                .orElseThrow(() -> ApiException.notFound("not_found", "Không tìm thấy lịch dẫn."));
        UserEntity saler = userRepo.findById(salerId)
                .filter(u -> u.isActive() && ("saler".equals(u.getRole()) || "admin".equals(u.getRole())))
                .orElseThrow(() -> ApiException.badRequest("invalid_saler", "Saler không hợp lệ hoặc đang ngừng hoạt động."));

        boolean wasPending = "pending_claim".equals(v.getStatus());
        v.setSalerId(saler.getId());
        if (wasPending) {
            v.setStatus("claimed");
            v.setClaimedAt(OffsetDateTime.now());
        }
        v.setRev(v.getRev() + 1);
        visitRepo.save(v);

        Map<String, Object> sync = new LinkedHashMap<>();
        sync.put("visit_id", v.getId().toString());
        sync.put("visit_code", v.getVisitCode());
        sync.put("status", v.getStatus());
        sync.put("saler_id", saler.getId().toString());
        sync.put("saler_name", saler.getFullName());
        sync.put("saler_code", saler.getUserCode());
        realtimeNotif.pushEventToAllConnected("visit_updated", sync);
        events.publishEvent(new TelegramEvents.VisitClaimedEvent(v.getId(), v.getVisitCode(), saler.getFullName(), saler.getUserCode(), "web"));
        return Map.of("ok", true, "saler_id", saler.getId(), "status", v.getStatus());
    }

    public static String formatPublicAddress(BuildingEntity b) {
        if (b == null) return "";
        return String.join(", ", Stream.of(b.getStreet(), b.getWard(), b.getDistrict(), b.getCity())
                .filter(s -> s != null && !s.isBlank()).toList());
    }

    public static Map<String, Object> buildAcceptedVisitDetails(VisitEntity v, RoomEntity room, BuildingEntity building, CustomerEntity customer) {
        Map<String, Object> details = new LinkedHashMap<>();
        if (building != null) {
            details.put("real_address", building.getRealAddress());
            details.put("public_address", formatPublicAddress(building));
            if (!building.isSingleRoom()) {
                details.put("building_code", building.getCode());
                details.put("building_name", building.getName());
            }
            if (building.getPublicNote() != null && !building.getPublicNote().isBlank()) {
                details.put("public_note", building.getPublicNote());
            }
            if (building.getPrivateNote() != null && !building.getPrivateNote().isBlank()) {
                details.put("private_note", building.getPrivateNote());
            }
        }
        if (room != null) {
            details.put("room_code", room.getRoomCode());
            details.put("room_name", room.getRoomName());
            if (room.getFloor() != null) details.put("floor", room.getFloor());
            if (room.getUnitLabel() != null && !room.getUnitLabel().isBlank()) details.put("unit_label", room.getUnitLabel());
            details.put("price", room.getDiscountPrice() != null ? room.getDiscountPrice() : room.getPrice());
        }
        if (customer != null) {
            details.put("customer_name", customer.getFullName());
            details.put("customer_phone", customer.getPhone());
        }
        if (v.getCustomerNote() != null && !v.getCustomerNote().isBlank()) {
            details.put("customer_note", v.getCustomerNote());
        }
        details.put("scheduled_at", VN_FMT.format(v.getScheduledAt()));
        return details;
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

package com.hatiliving.backend.service;

import com.hatiliving.backend.config.ApiException;
import com.hatiliving.backend.entity.*;
import com.hatiliving.backend.repository.*;
import com.hatiliving.backend.security.HatiPrincipal;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.*;

@Service
public class RoomService {
    private static final Set<String> VALID_DESIGNS = Set.of(
            "studio", "duplex", "1pn", "2pn", "3pn", "gac", "loft",
            "one_bedroom", "mezzanine", "serviced_apartment", "normal_room", "penthouse", "officetel"
    );
    private static final Set<String> VALID_STATUSES = Set.of("available", "reserved", "rented", "maintenance");

    private final RoomRepository roomRepo;
    private final BuildingRepository buildingRepo;
    private final LandlordRepository landlordRepo;
    private final RoomPrivateDetailRepository privateRepo;
    private final RoomMediaRepository mediaRepo;
    private final RoomDeleteRequestRepository deleteReqRepo;
    private final UserRepository userRepo;
    private final RealtimeNotificationService realtimeNotif;

    public RoomService(RoomRepository roomRepo, BuildingRepository buildingRepo,
                       LandlordRepository landlordRepo, RoomPrivateDetailRepository privateRepo,
                       RoomMediaRepository mediaRepo, RoomDeleteRequestRepository deleteReqRepo,
                       UserRepository userRepo, RealtimeNotificationService realtimeNotif) {
        this.roomRepo = roomRepo;
        this.buildingRepo = buildingRepo;
        this.landlordRepo = landlordRepo;
        this.privateRepo = privateRepo;
        this.mediaRepo = mediaRepo;
        this.deleteReqRepo = deleteReqRepo;
        this.userRepo = userRepo;
        this.realtimeNotif = realtimeNotif;
    }

    public List<Map<String, Object>> listCatalog(HatiPrincipal actor, String statusFilter, String approvalFilter,
                                                 String district, String design, String q, boolean mineOnly) {
        boolean isAdmin = actor.isAdmin();
        boolean isCtv = actor.isCtv();

        List<RoomEntity> rooms = roomRepo.findByDeletedAtIsNullOrderByCreatedAtDesc();
        Map<UUID, BuildingEntity> buildings = new HashMap<>();
        buildingRepo.findAll().forEach(b -> buildings.put(b.getId(), b));
        Map<UUID, RoomPrivateDetailEntity> privates = new HashMap<>();
        if (isAdmin) privateRepo.findAll().forEach(p -> privates.put(p.getRoomId(), p));

        List<UUID> ids = rooms.stream().map(RoomEntity::getId).toList();
        Map<UUID, List<RoomMediaEntity>> mediaByRoom = new HashMap<>();
        if (!ids.isEmpty()) {
            for (RoomMediaEntity m : mediaRepo.findByRoomIdInOrderBySortOrderAscCreatedAtAsc(ids)) {
                mediaByRoom.computeIfAbsent(m.getRoomId(), k -> new ArrayList<>()).add(m);
            }
        }

        String kw = q == null ? "" : q.trim().toLowerCase();
        return rooms.stream()
                .filter(r -> !mineOnly || r.getCreatedBy().equals(actor.userId()))
                .filter(r -> mineOnly || !isCtv || ("approved".equals(r.getApprovalStatus()) && "available".equals(r.getStatus())))
                .filter(r -> mineOnly || !actor.isSaler() || "approved".equals(r.getApprovalStatus()) || r.getCreatedBy().equals(actor.userId()))
                .filter(r -> statusFilter == null || statusFilter.isBlank() || "all".equals(statusFilter) || statusFilter.equals(r.getStatus()))
                .filter(r -> approvalFilter == null || approvalFilter.isBlank() || "all".equals(approvalFilter) || approvalFilter.equals(r.getApprovalStatus()))
                .filter(r -> {
                    BuildingEntity b = buildings.get(r.getBuildingId());
                    if (b == null) return false;
                    if (district != null && !district.isBlank() && !"all".equals(district) && !district.equalsIgnoreCase(b.getDistrict())) {
                        return false;
                    }
                    if (design != null && !design.isBlank() && !"all".equals(design) && !design.equalsIgnoreCase(r.getDesign())) {
                        return false;
                    }
                    if (kw.isEmpty()) return true;
                    return r.getRoomName().toLowerCase().contains(kw)
                            || r.getRoomCode().toLowerCase().contains(kw)
                            || b.getDistrict().toLowerCase().contains(kw)
                            || b.getStreet().toLowerCase().contains(kw)
                            || b.getWard().toLowerCase().contains(kw)
                            || b.getName().toLowerCase().contains(kw);
                })
                .map(r -> toRoomMap(r, buildings.get(r.getBuildingId()), mediaByRoom.getOrDefault(r.getId(), List.of()),
                        isAdmin ? privates.get(r.getId()) : null, null, actor))
                .toList();
    }

    public Map<String, Object> getRoomDetail(HatiPrincipal actor, UUID roomId) {
        RoomEntity room = roomRepo.findById(roomId)
                .filter(r -> r.getDeletedAt() == null)
                .orElseThrow(() -> ApiException.notFound("not_found", "Không tìm thấy phòng."));

        if (actor.isCtv() && (!"approved".equals(room.getApprovalStatus()) || !"available".equals(room.getStatus()))
                && !room.getCreatedBy().equals(actor.userId())) {
            throw ApiException.forbidden("forbidden", "Phòng chưa sẵn sàng cho cộng tác viên.");
        }
        if (actor.isSaler() && !"approved".equals(room.getApprovalStatus()) && !room.getCreatedBy().equals(actor.userId())) {
            throw ApiException.forbidden("forbidden", "Bạn không có quyền xem phòng chờ duyệt của người khác.");
        }

        BuildingEntity building = buildingRepo.findById(room.getBuildingId())
                .orElseThrow(() -> ApiException.notFound("not_found", "Không tìm thấy tòa nhà."));
        List<RoomMediaEntity> media = mediaRepo.findByRoomIdOrderByMediaTypeAscSortOrderAscCreatedAtAsc(roomId);
        RoomPrivateDetailEntity priv = actor.isAdmin() ? privateRepo.findById(roomId).orElse(null) : null;
        LandlordEntity landlord = null;
        if (actor.isAdmin()) {
            UUID lid = (priv != null && priv.getLandlordOverrideId() != null) ? priv.getLandlordOverrideId() : building.getLandlordId();
            if (lid != null) landlord = landlordRepo.findById(lid).orElse(null);
        }
        return toRoomMap(room, building, media, priv, landlord, actor);
    }

    @Transactional
    public Map<String, Object> submitRoom(HatiPrincipal actor, Map<String, Object> body) {
        if (!actor.isAdmin() && !actor.isSaler() && !actor.isCtv()) {
            throw ApiException.forbidden("forbidden", "Chỉ Admin, Saler hoặc CTV được đăng phòng.");
        }

        String roomName = reqText(body.get("room_name"), "Tên phòng bắt buộc.");
        long price = parseLong(body.get("price"), "Giá thuê không hợp lệ.");
        if (price <= 0) throw ApiException.badRequest("invalid_price", "Giá thuê phải lớn hơn 0.");

        Long discountPrice = parseOptionalLong(body.get("discount_price"));
        if (discountPrice != null && (discountPrice <= 0 || discountPrice >= price)) {
            throw ApiException.badRequest("invalid_discount", "Giá ưu đãi phải nhỏ hơn giá niêm yết.");
        }

        String design = reqText(body.get("design"), "Thiết kế phòng bắt buộc.");
        if (!VALID_DESIGNS.contains(design)) {
            throw ApiException.badRequest("invalid_design", "Thiết kế phòng không hợp lệ.");
        }

        String customCode = trimOrNull(body.get("room_code"));
        String roomCode;
        if (customCode != null) {
            roomCode = customCode.toUpperCase();
            if (!roomCode.matches("^[A-Z0-9][A-Z0-9_-]{1,31}$")) {
                throw ApiException.badRequest("invalid_room_code", "Mã phòng chỉ gồm chữ cái hoa, số, gạch ngang/dưới (2-32 ký tự).");
            }
            if (roomRepo.existsByRoomCodeIgnoreCaseAndDeletedAtIsNull(roomCode)) {
                throw ApiException.conflict("duplicate_room_code", "Mã phòng đã tồn tại trong hệ thống.");
            }
        } else {
            roomCode = generateRoomCode();
        }

        // Resolve or auto-create single-room building (3NF: location lives once on buildings)
        BuildingEntity building;
        UUID landlordId = resolveOrCreateLandlord(actor, body);
        UUID buildingId = parseUuid(body.get("building_id"));
        if (buildingId != null) {
            building = buildingRepo.findById(buildingId)
                    .orElseThrow(() -> ApiException.badRequest("invalid_building", "Tòa nhà không tồn tại."));
        } else {
            building = new BuildingEntity();
            building.setCode("SR" + Math.abs(UUID.randomUUID().hashCode() % 900000 + 100000));
            building.setName(roomName);
            building.setSingleRoom(true);
            building.setCity(reqText(body.getOrDefault("city", "TP.HCM"), "Thành phố bắt buộc."));
            building.setDistrict(reqText(body.get("district"), "Quận/Huyện bắt buộc."));
            building.setWard(reqText(body.get("ward"), "Phường/Xã bắt buộc."));
            building.setStreet(reqText(body.get("street"), "Đường bắt buộc."));
            building.setRealAddress(reqText(body.getOrDefault("real_address", body.get("street")), "Địa chỉ thật bắt buộc."));
            building.setLandlordId(landlordId);
            building.setCreatedBy(actor.userId());
            building = buildingRepo.save(building);
        }

        RoomEntity room = new RoomEntity();
        room.setBuildingId(building.getId());
        room.setRoomCode(roomCode);
        room.setFloor(parseOptionalInt(body.get("floor")));
        room.setUnitLabel(trimOrNull(body.get("unit_label")));
        room.setRoomName(roomName);
        room.setPrice(price);
        room.setDiscountPrice(discountPrice);
        room.setArea(parseOptionalDecimal(body.get("area")));
        room.setDesign(design);
        room.setMoveInTime(trimOrNull(body.get("move_in_time")));
        room.setDepositMonths(parseOptionalDecimal(body.get("deposit_months")));
        room.setDescription(trimOrNull(body.get("description")));
        room.setStatus("available");
        room.setApprovalStatus(actor.isAdmin() ? "approved" : "pending");
        room.setCreatedBy(actor.userId());
        if (actor.isAdmin()) {
            room.setApprovedBy(actor.userId());
            room.setApprovedAt(OffsetDateTime.now());
        }
        room = roomRepo.save(room);

        RoomPrivateDetailEntity priv = new RoomPrivateDetailEntity();
        priv.setRoomId(room.getId());
        priv.setCommissionType(trimOrNull(body.get("commission_type")));
        priv.setCommissionValue(parseOptionalDecimal(body.get("commission_value")));
        priv.setCommissionPaymentTerms(trimOrNull(body.get("commission_payment_terms")));
        priv.setCommissionPolicy(trimOrNull(body.get("commission_policy")));
        priv.setMinimumLeaseMonths(parseOptionalInt(body.get("minimum_lease_months")));
        priv.setInternalNote(trimOrNull(body.get("internal_note")));
        privateRepo.save(priv);

        if (!actor.isAdmin()) {
            String roleTag = actor.isCtv() ? "CTV" : "Saler";
            realtimeNotif.notifyAdmins(
                    "room_pending_" + room.getId(),
                    "Phòng mới chờ duyệt: " + room.getRoomCode(),
                    actor.fullName() + " (" + roleTag + ") vừa đăng \"" + room.getRoomName() + "\" — cần Admin kiểm tra & duyệt.",
                    "/rooms/" + room.getId() + "/manage/premium",
                    "room_pending"
            );
        }

        return Map.of("id", room.getId(), "room_code", room.getRoomCode(), "approval_status", room.getApprovalStatus());
    }

    @Transactional
    public Map<String, Object> updateRoom(HatiPrincipal admin, UUID roomId, Map<String, Object> body) {
        if (!admin.isAdmin()) throw ApiException.forbidden("forbidden", "Chỉ Admin được cập nhật phòng.");
        RoomEntity room = roomRepo.findByIdForUpdate(roomId)
                .filter(r -> r.getDeletedAt() == null)
                .orElseThrow(() -> ApiException.notFound("not_found", "Không tìm thấy phòng."));

        if (body.containsKey("room_name")) room.setRoomName(reqText(body.get("room_name"), "Tên phòng không được trống."));
        if (body.containsKey("room_code")) {
            String nextCode = reqText(body.get("room_code"), "Mã phòng không hợp lệ.").toUpperCase();
            if (roomRepo.existsByRoomCodeIgnoreCaseAndDeletedAtIsNullAndIdNot(nextCode, roomId)) {
                throw ApiException.conflict("duplicate_room_code", "Mã phòng đã tồn tại.");
            }
            room.setRoomCode(nextCode);
        }
        if (body.containsKey("price")) room.setPrice(parseLong(body.get("price"), "Giá thuê không hợp lệ."));
        if (body.containsKey("discount_price")) room.setDiscountPrice(parseOptionalLong(body.get("discount_price")));
        if (body.containsKey("area")) room.setArea(parseOptionalDecimal(body.get("area")));
        if (body.containsKey("design")) room.setDesign(reqText(body.get("design"), "Thiết kế không hợp lệ."));
        if (body.containsKey("description")) room.setDescription(trimOrNull(body.get("description")));
        if (body.containsKey("move_in_time")) room.setMoveInTime(trimOrNull(body.get("move_in_time")));
        if (body.containsKey("expected_available_at")) {
            String rawDate = trimOrNull(body.get("expected_available_at"));
            room.setExpectedAvailableAt(rawDate == null ? null : LocalDate.parse(rawDate));
        }
        if (body.containsKey("status")) {
            String nextStatus = reqText(body.get("status"), "Trạng thái không hợp lệ.");
            if (!VALID_STATUSES.contains(nextStatus)) throw ApiException.badRequest("invalid_status", "Trạng thái phòng không hợp lệ.");
            room.setStatus(nextStatus);
        }
        roomRepo.save(room);
        return Map.of("ok", true);
    }

    @Transactional
    public Map<String, Object> updatePrivateDetails(HatiPrincipal admin, UUID roomId, Map<String, Object> body) {
        if (!admin.isAdmin()) throw ApiException.forbidden("forbidden", "Chỉ Admin được sửa thông tin nội bộ.");
        RoomEntity room = roomRepo.findById(roomId).filter(r -> r.getDeletedAt() == null)
                .orElseThrow(() -> ApiException.notFound("not_found", "Không tìm thấy phòng."));

        BuildingEntity building = buildingRepo.findById(room.getBuildingId())
                .orElseThrow(() -> ApiException.notFound("not_found", "Không tìm thấy tòa nhà."));

        if (body.containsKey("real_address")) {
            String addr = trimOrNull(body.get("real_address"));
            if (addr != null) {
                building.setRealAddress(addr);
                buildingRepo.save(building);
            }
        }
        UUID landlordId = resolveOrCreateLandlord(admin, body);

        RoomPrivateDetailEntity priv = privateRepo.findById(roomId).orElseGet(() -> {
            RoomPrivateDetailEntity p = new RoomPrivateDetailEntity();
            p.setRoomId(roomId);
            return p;
        });
        if (landlordId != null) {
            priv.setLandlordOverrideId(landlordId);
        } else if (body.containsKey("owner_note")) {
            UUID existingLid = priv.getLandlordOverrideId() != null ? priv.getLandlordOverrideId() : building.getLandlordId();
            if (existingLid != null) {
                landlordRepo.findById(existingLid).ifPresent(l -> {
                    l.setNote(trimOrNull(body.get("owner_note")));
                    landlordRepo.save(l);
                });
            }
        }
        if (body.containsKey("commission_type")) priv.setCommissionType(trimOrNull(body.get("commission_type")));
        if (body.containsKey("commission_value")) priv.setCommissionValue(parseOptionalDecimal(body.get("commission_value")));
        if (body.containsKey("commission_payment_terms")) priv.setCommissionPaymentTerms(trimOrNull(body.get("commission_payment_terms")));
        if (body.containsKey("commission_policy")) priv.setCommissionPolicy(trimOrNull(body.get("commission_policy")));
        if (body.containsKey("minimum_lease_months")) priv.setMinimumLeaseMonths(parseOptionalInt(body.get("minimum_lease_months")));
        if (body.containsKey("internal_note")) priv.setInternalNote(trimOrNull(body.get("internal_note")));
        privateRepo.save(priv);
        return Map.of("ok", true);
    }

    @Transactional
    public Map<String, Object> verifyRoom(HatiPrincipal admin, UUID roomId, String status) {
        if (!admin.isAdmin()) throw ApiException.forbidden("forbidden", "Chỉ Admin được xác minh tình trạng phòng.");
        if (!VALID_STATUSES.contains(status)) throw ApiException.badRequest("invalid_status", "Trạng thái không hợp lệ.");
        RoomEntity room = roomRepo.findByIdForUpdate(roomId).filter(r -> r.getDeletedAt() == null)
                .orElseThrow(() -> ApiException.notFound("not_found", "Không tìm thấy phòng."));
        room.setStatus(status);
        room.setLastVerifiedBy(admin.userId());
        room.setLastVerifiedAt(OffsetDateTime.now());
        roomRepo.save(room);
        return Map.of("ok", true, "last_verified_at", room.getLastVerifiedAt());
    }

    @Transactional
    public Map<String, Object> reviewRoom(HatiPrincipal admin, UUID roomId, String decision, String reason) {
        if (!admin.isAdmin()) throw ApiException.forbidden("forbidden", "Chỉ Admin được duyệt phòng.");
        if (!"approved".equals(decision) && !"rejected".equals(decision)) {
            throw ApiException.badRequest("invalid_decision", "Quyết định phải là approved hoặc rejected.");
        }
        RoomEntity room = roomRepo.findByIdForUpdate(roomId).filter(r -> r.getDeletedAt() == null)
                .orElseThrow(() -> ApiException.notFound("not_found", "Không tìm thấy phòng."));
        room.setApprovalStatus(decision);
        room.setApprovedBy(admin.userId());
        room.setApprovedAt(OffsetDateTime.now());
        room.setRejectionReason("rejected".equals(decision) ? trimOrNull(reason) : null);
        roomRepo.save(room);

        if (!room.getCreatedBy().equals(admin.userId())) {
            boolean approved = "approved".equals(decision);
            String title = (approved ? "Phòng đã được duyệt: " : "Phòng bị từ chối: ") + room.getRoomCode();
            String body = approved
                    ? "Phòng \"" + room.getRoomName() + "\" đã được Admin phê duyệt và hiển thị trên kho phòng."
                    : "Phòng \"" + room.getRoomName() + "\" chưa đạt duyệt. Lý do: " + Objects.toString(trimOrNull(reason), "Không rõ");
            String href = "/rooms/" + room.getId();
            UserEntity creator = userRepo.findById(room.getCreatedBy()).orElse(null);
            if (creator != null && "ctv".equals(creator.getRole())) {
                href = approved ? "/partner/rooms/" + room.getId() : "/partner";
            }
            realtimeNotif.notifyAndPush(
                    room.getCreatedBy(),
                    "room_review_" + room.getId() + "_" + System.currentTimeMillis(),
                    title,
                    body,
                    href,
                    approved ? "room_approved" : "room_rejected"
            );
        }
        return Map.of("ok", true);
    }

    @Transactional
    public Map<String, Object> requestDelete(HatiPrincipal actor, UUID roomId, String reason) {
        if (!actor.isAdmin() && !actor.isSaler()) throw ApiException.forbidden("forbidden", "Không có quyền xóa.");
        RoomEntity room = roomRepo.findByIdForUpdate(roomId).filter(r -> r.getDeletedAt() == null)
                .orElseThrow(() -> ApiException.notFound("not_found", "Không tìm thấy phòng."));
        String cleanReason = reqText(reason, "Cần nhập lý do xóa (ít nhất 3 ký tự).");
        if (cleanReason.length() < 3) throw ApiException.badRequest("invalid_reason", "Lý do xóa cần ít nhất 3 ký tự.");

        if (actor.isAdmin()) {
            room.setDeletedAt(OffsetDateTime.now());
            roomRepo.save(room);
            return Map.of("ok", true, "deleted", true);
        }
        RoomDeleteRequestEntity req = new RoomDeleteRequestEntity();
        req.setRoomId(roomId);
        req.setReason(cleanReason);
        req.setRequestedBy(actor.userId());
        req.setStatus("pending");
        deleteReqRepo.save(req);
        return Map.of("ok", true, "pending", true);
    }

    @Transactional
    public Map<String, Object> decideDelete(HatiPrincipal admin, UUID reqId, String action, String reason) {
        if (!admin.isAdmin()) throw ApiException.forbidden("forbidden", "Chỉ Admin được duyệt xóa/khôi phục.");
        if ("restore".equals(action)) {
            RoomEntity room = roomRepo.findByIdForUpdate(reqId)
                    .orElseThrow(() -> ApiException.notFound("not_found", "Không tìm thấy phòng trong thùng rác."));
            room.setDeletedAt(null);
            roomRepo.save(room);
            return Map.of("ok", true);
        }
        RoomDeleteRequestEntity req = deleteReqRepo.findById(reqId)
                .orElseThrow(() -> ApiException.notFound("not_found", "Không tìm thấy yêu cầu xóa."));
        req.setDecidedBy(admin.userId());
        req.setDecidedAt(OffsetDateTime.now());
        req.setDecisionReason(trimOrNull(reason));
        if ("approve".equals(action)) {
            req.setStatus("approved");
            roomRepo.findByIdForUpdate(req.getRoomId()).ifPresent(r -> {
                r.setDeletedAt(OffsetDateTime.now());
                roomRepo.save(r);
            });
        } else {
            req.setStatus("rejected");
        }
        deleteReqRepo.save(req);
        return Map.of("ok", true);
    }

    public Map<String, Object> listDeletionQueue(HatiPrincipal actor) {
        Map<UUID, UserEntity> users = new HashMap<>();
        userRepo.findAll().forEach(u -> users.put(u.getId(), u));
        Map<UUID, RoomEntity> allRooms = new HashMap<>();
        roomRepo.findAll().forEach(r -> allRooms.put(r.getId(), r));

        List<Map<String, Object>> requests = deleteReqRepo.findAllByOrderByRequestedAtDesc().stream()
                .filter(d -> actor.isAdmin() || d.getRequestedBy().equals(actor.userId()))
                .map(d -> {
                    RoomEntity r = allRooms.get(d.getRoomId());
                    UserEntity u = users.get(d.getRequestedBy());
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("id", d.getId());
                    m.put("room_id", d.getRoomId());
                    m.put("room_code", r != null ? r.getRoomCode() : null);
                    m.put("room_name", r != null ? r.getRoomName() : null);
                    m.put("reason", d.getReason());
                    m.put("status", d.getStatus());
                    m.put("requested_at", d.getRequestedAt());
                    m.put("requested_by", u != null ? u.getFullName() : null);
                    return m;
                }).toList();

        List<Map<String, Object>> trash = actor.isAdmin()
                ? roomRepo.findByDeletedAtIsNotNullOrderByDeletedAtDesc().stream().map(r -> Map.<String, Object>of(
                        "id", r.getId(),
                        "room_code", r.getRoomCode(),
                        "room_name", r.getRoomName(),
                        "deleted_at", r.getDeletedAt()
                )).toList()
                : List.of();

        return Map.of("requests", requests, "trash", trash);
    }

    private Map<String, Object> toRoomMap(RoomEntity r, BuildingEntity b, List<RoomMediaEntity> media,
                                          RoomPrivateDetailEntity priv, LandlordEntity landlord, HatiPrincipal actor) {
        boolean canSeeSensitive = actor.isAdmin() || actor.isSaler();
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", r.getId());
        m.put("building_id", r.getBuildingId());
        m.put("room_code", r.getRoomCode());
        m.put("floor", r.getFloor());
        m.put("unit_label", r.getUnitLabel());
        m.put("room_name", r.getRoomName());
        m.put("price", r.getPrice());
        m.put("discount_price", r.getDiscountPrice());
        m.put("area", r.getArea());
        m.put("design", r.getDesign());
        m.put("move_in_time", r.getMoveInTime());
        m.put("deposit_months", r.getDepositMonths());
        m.put("description", r.getDescription());
        m.put("status", r.getStatus());
        m.put("approval_status", r.getApprovalStatus());
        m.put("rejection_reason", actor.isAdmin() || r.getCreatedBy().equals(actor.userId()) ? r.getRejectionReason() : null);
        m.put("created_by", r.getCreatedBy());
        m.put("last_verified_at", r.getLastVerifiedAt());
        m.put("expected_available_at", r.getExpectedAvailableAt());
        m.put("created_at", r.getCreatedAt());
        m.put("updated_at", r.getUpdatedAt());

        if (b != null) {
            m.put("building_code", b.isSingleRoom() ? null : b.getCode());
            m.put("building_name", b.isSingleRoom() ? null : b.getName());
            m.put("city", b.getCity());
            m.put("district", b.getDistrict());
            m.put("ward", b.getWard());
            m.put("street", b.getStreet());
            if (canSeeSensitive) {
                m.put("real_address", b.getRealAddress());
            }
        }

        List<String> images = new ArrayList<>();
        String videoUrl = null;
        List<Map<String, Object>> mediaItems = new ArrayList<>();
        for (RoomMediaEntity item : media) {
            String url = "/api/v1/media/files/" + item.getId();
            mediaItems.add(Map.of(
                    "id", item.getId(),
                    "media_type", item.getMediaType(),
                    "mime_type", item.getMimeType(),
                    "sort_order", item.getSortOrder(),
                    "is_cover", item.isCover(),
                    "url", url
            ));
            if ("image".equals(item.getMediaType())) {
                images.add(url);
            } else if ("video".equals(item.getMediaType()) && videoUrl == null) {
                videoUrl = url;
            }
        }
        m.put("images", images);
        m.put("video_url", videoUrl);
        m.put("media", mediaItems);

        if (actor.isAdmin() && priv != null) {
            Map<String, Object> pm = new LinkedHashMap<>();
            pm.put("commission_type", priv.getCommissionType());
            pm.put("commission_value", priv.getCommissionValue());
            pm.put("commission_payment_terms", priv.getCommissionPaymentTerms());
            pm.put("commission_policy", priv.getCommissionPolicy());
            pm.put("minimum_lease_months", priv.getMinimumLeaseMonths());
            pm.put("internal_note", priv.getInternalNote());
            if (landlord != null) {
                pm.put("owner_name", landlord.getFullName());
                pm.put("owner_phone", landlord.getPhone());
                pm.put("owner_zalo", landlord.getZalo());
                pm.put("owner_note", landlord.getNote());
            }
            m.put("private_details", pm);
        }
        return m;
    }

    private UUID resolveOrCreateLandlord(HatiPrincipal actor, Map<String, Object> body) {
        String phone = trimOrNull(body.get("owner_phone"));
        if (phone == null) return null;
        LandlordEntity landlord = landlordRepo.findByPhone(phone).orElseGet(LandlordEntity::new);
        landlord.setPhone(phone);
        if (body.get("owner_name") != null) landlord.setFullName(trimOrNull(body.get("owner_name")));
        if (body.get("owner_zalo") != null) landlord.setZalo(trimOrNull(body.get("owner_zalo")));
        if (body.containsKey("owner_note")) landlord.setNote(trimOrNull(body.get("owner_note")));
        if (landlord.getCreatedBy() == null) landlord.setCreatedBy(actor.userId());
        return landlordRepo.save(landlord).getId();
    }

    private String generateRoomCode() {
        long base = roomRepo.count() + 1;
        for (int i = 0; i < 50; i++) {
            String candidate = "HT-" + String.format("%06d", base + i);
            if (!roomRepo.existsByRoomCodeIgnoreCaseAndDeletedAtIsNull(candidate)) return candidate;
        }
        return "HT-" + Math.abs(UUID.randomUUID().hashCode() % 900000 + 100000);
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

    private UUID parseUuid(Object raw) {
        String s = trimOrNull(raw);
        if (s == null) return null;
        try { return UUID.fromString(s); } catch (Exception e) { throw ApiException.badRequest("invalid_uuid", "UUID không hợp lệ."); }
    }

    private long parseLong(Object raw, String msg) {
        try { return Long.parseLong(String.valueOf(raw)); } catch (Exception e) { throw ApiException.badRequest("invalid", msg); }
    }

    private Long parseOptionalLong(Object raw) {
        String s = trimOrNull(raw);
        if (s == null) return null;
        return Long.parseLong(s);
    }

    private Integer parseOptionalInt(Object raw) {
        String s = trimOrNull(raw);
        if (s == null) return null;
        return Integer.parseInt(s);
    }

    private BigDecimal parseOptionalDecimal(Object raw) {
        String s = trimOrNull(raw);
        if (s == null) return null;
        return new BigDecimal(s);
    }
}

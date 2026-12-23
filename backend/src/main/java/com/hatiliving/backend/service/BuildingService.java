package com.hatiliving.backend.service;

import com.hatiliving.backend.config.ApiException;
import com.hatiliving.backend.entity.BuildingEntity;
import com.hatiliving.backend.entity.LandlordEntity;
import com.hatiliving.backend.entity.RoomEntity;
import com.hatiliving.backend.repository.BuildingRepository;
import com.hatiliving.backend.repository.LandlordRepository;
import com.hatiliving.backend.repository.RoomRepository;
import com.hatiliving.backend.security.HatiPrincipal;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.text.Normalizer;
import java.util.*;

@Service
public class BuildingService {
    private final BuildingRepository buildingRepo;
    private final LandlordRepository landlordRepo;
    private final RoomRepository roomRepo;

    public BuildingService(BuildingRepository buildingRepo, LandlordRepository landlordRepo, RoomRepository roomRepo) {
        this.buildingRepo = buildingRepo;
        this.landlordRepo = landlordRepo;
        this.roomRepo = roomRepo;
    }

    public Map<String, Object> listBuildings(HatiPrincipal actor, String query, boolean includeArchived) {
        boolean isAdmin = actor.isAdmin();
        List<RoomEntity> allRooms = roomRepo.findByDeletedAtIsNullOrderByCreatedAtDesc();
        Map<UUID, List<RoomEntity>> roomsByBuilding = new HashMap<>();
        for (RoomEntity r : allRooms) {
            roomsByBuilding.computeIfAbsent(r.getBuildingId(), k -> new ArrayList<>()).add(r);
        }

        String q = query == null ? "" : query.trim().toLowerCase();
        List<Map<String, Object>> rows = buildingRepo.findAllByOrderByCreatedAtDesc().stream()
                .filter(b -> !b.isSingleRoom())
                .filter(b -> includeArchived || !b.isArchived())
                .filter(b -> q.isEmpty()
                        || b.getName().toLowerCase().contains(q)
                        || b.getCode().toLowerCase().contains(q)
                        || b.getDistrict().toLowerCase().contains(q)
                        || b.getStreet().toLowerCase().contains(q))
                .map(b -> {
                    List<RoomEntity> rList = roomsByBuilding.getOrDefault(b.getId(), List.of());
                    long avail = rList.stream().filter(r -> "available".equals(r.getStatus())).count();
                    Map<String, Object> row = new LinkedHashMap<>();
                    row.put("id", b.getId());
                    row.put("code", b.getCode());
                    row.put("name", b.getName());
                    row.put("city", b.getCity());
                    row.put("district", b.getDistrict());
                    row.put("ward", b.getWard());
                    row.put("street", b.getStreet());
                    row.put("archived", b.isArchived());
                    row.put("rev", b.getRev());
                    row.put("has_owner", b.getLandlordId() != null);
                    row.put("rooms", rList.size());
                    row.put("available", avail);
                    if (isAdmin) {
                        row.put("real_address", b.getRealAddress());
                    }
                    return row;
                }).toList();

        return Map.of(
                "role", actor.role(),
                "manage", isAdmin,
                "buildings", rows,
                "total", rows.size(),
                "more", false
        );
    }

    public Map<String, Object> getBuildingDetail(HatiPrincipal actor, UUID id) {
        boolean isAdmin = actor.isAdmin();
        BuildingEntity b = buildingRepo.findById(id)
                .orElseThrow(() -> ApiException.notFound("not_found", "Không tìm thấy tòa nhà."));
        LandlordEntity landlord = (isAdmin && b.getLandlordId() != null)
                ? landlordRepo.findById(b.getLandlordId()).orElse(null) : null;

        Map<String, Object> bMap = new LinkedHashMap<>();
        bMap.put("id", b.getId());
        bMap.put("code", b.getCode());
        bMap.put("name", b.getName());
        bMap.put("city", b.getCity());
        bMap.put("district", b.getDistrict());
        bMap.put("ward", b.getWard());
        bMap.put("street", b.getStreet());
        bMap.put("public_note", b.getPublicNote());
        bMap.put("archived", b.isArchived());
        bMap.put("rev", b.getRev());
        bMap.put("has_owner", b.getLandlordId() != null);
        if (isAdmin) {
            bMap.put("real_address", b.getRealAddress());
            bMap.put("private_note", b.getPrivateNote());
            bMap.put("owner_name", landlord != null ? landlord.getFullName() : null);
            bMap.put("owner_phone", landlord != null ? landlord.getPhone() : null);
            bMap.put("owner_zalo", landlord != null ? landlord.getZalo() : null);
        }

        List<RoomEntity> roomEntities = roomRepo.findByBuildingIdAndDeletedAtIsNullOrderByFloorAscUnitLabelAscCreatedAtDesc(b.getId());
        List<Map<String, Object>> rooms = roomEntities.stream().map(r -> {
            Map<String, Object> rm = new LinkedHashMap<>();
            rm.put("id", r.getId());
            rm.put("code", r.getRoomCode());
            rm.put("name", r.getRoomName());
            rm.put("price", r.getPrice());
            rm.put("discount_price", r.getDiscountPrice());
            rm.put("area", r.getArea());
            rm.put("design", r.getDesign());
            rm.put("status", r.getStatus());
            rm.put("approval", r.getApprovalStatus());
            rm.put("move_in", r.getMoveInTime());
            rm.put("floor", r.getFloor());
            rm.put("unit", r.getUnitLabel());
            rm.put("street", b.getStreet());
            rm.put("ward", b.getWard());
            rm.put("district", b.getDistrict());
            return rm;
        }).toList();

        bMap.put("rooms", rooms.size());
        bMap.put("available", roomEntities.stream().filter(r -> "available".equals(r.getStatus())).count());

        return Map.of(
                "role", actor.role(),
                "manage", isAdmin,
                "building", bMap,
                "rooms", rooms,
                "history", List.of()
        );
    }

    @Transactional
    public Map<String, Object> createOrUpdateBuilding(HatiPrincipal admin, UUID existingId, Map<String, Object> body) {
        if (!admin.isAdmin()) throw ApiException.forbidden("forbidden", "Chỉ Admin được quản lý tòa nhà.");
        String name = reqText(body.get("name"), "Tên tòa nhà bắt buộc.");
        String city = reqText(body.getOrDefault("city", "TP.HCM"), "Thành phố bắt buộc.");
        String district = reqText(body.get("district"), "Quận/Huyện bắt buộc.");
        String ward = reqText(body.get("ward"), "Phường/Xã bắt buộc.");
        String street = reqText(body.get("street"), "Tên đường bắt buộc.");
        String realAddress = reqText(body.getOrDefault("real_address", street), "Địa chỉ thật bắt buộc.");

        String ownerPhone = trimOrNull(body.get("owner_phone"));
        UUID landlordId = null;
        if (ownerPhone != null) {
            LandlordEntity landlord = landlordRepo.findByPhone(ownerPhone).orElseGet(LandlordEntity::new);
            landlord.setPhone(ownerPhone);
            if (body.get("owner_name") != null) landlord.setFullName(trimOrNull(body.get("owner_name")));
            if (body.get("owner_zalo") != null) landlord.setZalo(trimOrNull(body.get("owner_zalo")));
            if (landlord.getCreatedBy() == null) landlord.setCreatedBy(admin.userId());
            landlordId = landlordRepo.save(landlord).getId();
        }

        BuildingEntity b;
        if (existingId != null) {
            b = buildingRepo.findById(existingId).orElseThrow(() -> ApiException.notFound("not_found", "Không tìm thấy tòa nhà."));
            b.setRev(b.getRev() + 1);
        } else {
            b = new BuildingEntity();
            String reqCode = trimOrNull(body.get("code"));
            b.setCode(reqCode != null ? reqCode.toUpperCase() : "BD" + Math.abs(UUID.randomUUID().hashCode() % 900000 + 100000));
            b.setCreatedBy(admin.userId());
        }
        b.setName(name);
        b.setCity(city);
        b.setDistrict(district);
        b.setWard(ward);
        b.setStreet(street);
        b.setRealAddress(realAddress);
        b.setSingleRoom(false);
        if (landlordId != null) b.setLandlordId(landlordId);
        b.setPublicNote(trimOrNull(body.get("public_note")));
        b.setPrivateNote(trimOrNull(body.get("private_note")));
        b = buildingRepo.save(b);

        int linked = 0;
        if (existingId == null && body.get("rooms") instanceof List<?> roomIds) {
            for (Object rawId : roomIds) {
                if (rawId == null) continue;
                try {
                    UUID rid = UUID.fromString(String.valueOf(rawId).trim());
                    RoomEntity r = roomRepo.findById(rid).filter(x -> x.getDeletedAt() == null).orElse(null);
                    if (r != null) {
                        r.setBuildingId(b.getId());
                        roomRepo.save(r);
                        linked++;
                    }
                } catch (Exception ignored) {}
            }
        }

        Map<String, Object> resp = new LinkedHashMap<>();
        resp.put("id", b.getId());
        resp.put("code", b.getCode());
        resp.put("rev", b.getRev());
        resp.put("state", existingId != null ? "updated" : "created");
        resp.put("linked", linked);
        return resp;
    }

    @Transactional
    public Map<String, Object> setCode(HatiPrincipal admin, UUID id, String rawCode) {
        if (!admin.isAdmin()) throw ApiException.forbidden("forbidden", "Chỉ Admin được đổi mã tòa nhà.");
        BuildingEntity b = buildingRepo.findById(id)
                .orElseThrow(() -> ApiException.notFound("not_found", "Không tìm thấy tòa nhà."));
        String clean = rawCode == null ? "" : rawCode.trim().toUpperCase().replaceAll("\\s+", "-");
        if (!clean.matches("^[A-Z0-9-]{2,20}$")) {
            throw ApiException.badRequest("invalid_code", "Mã tòa nhà gồm 2-20 chữ in hoa, số hoặc dấu gạch ngang.");
        }
        if (clean.equalsIgnoreCase(b.getCode())) {
            return Map.of("state", "unchanged", "code", b.getCode(), "rev", b.getRev());
        }
        Optional<BuildingEntity> conflict = buildingRepo.findByCodeIgnoreCase(clean);
        if (conflict.isPresent() && !conflict.get().getId().equals(id)) {
            String suggest = clean + "-" + (Math.abs(UUID.randomUUID().hashCode() % 90) + 10);
            return Map.of("state", "code_taken", "code", clean, "suggest", suggest);
        }
        b.setCode(clean);
        b.setRev(b.getRev() + 1);
        b = buildingRepo.save(b);
        return Map.of("state", "updated", "code", b.getCode(), "rev", b.getRev());
    }

    public Map<String, Object> searchRoomsForLinking(HatiPrincipal admin, String query) {
        if (!admin.isAdmin()) throw ApiException.forbidden("forbidden", "Chỉ Admin được tìm phòng gắn tòa nhà.");
        Map<UUID, BuildingEntity> buildings = new HashMap<>();
        buildingRepo.findAll().forEach(b -> buildings.put(b.getId(), b));
        String needle = normalizeKey(query);
        List<Map<String, Object>> out = roomRepo.findByDeletedAtIsNullOrderByCreatedAtDesc().stream()
                .filter(r -> {
                    if (needle.isEmpty()) return true;
                    BuildingEntity b = buildings.get(r.getBuildingId());
                    String hay = normalizeKey(r.getRoomCode() + " " + r.getRoomName() + " "
                            + (b != null ? b.getName() + " " + b.getStreet() + " " + b.getDistrict() + " " + b.getRealAddress() : ""));
                    return hay.contains(needle);
                })
                .limit(40)
                .map(r -> {
                    BuildingEntity b = buildings.get(r.getBuildingId());
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("id", r.getId());
                    m.put("code", r.getRoomCode());
                    m.put("name", r.getRoomName());
                    m.put("status", r.getStatus());
                    m.put("approval", r.getApprovalStatus());
                    m.put("floor", r.getFloor());
                    m.put("unit", r.getUnitLabel());
                    if (b != null && !b.isSingleRoom()) {
                        m.put("building", Map.of("id", b.getId(), "code", b.getCode(), "name", b.getName()));
                    } else {
                        m.put("building", null);
                    }
                    return m;
                }).toList();
        return Map.of("rooms", out);
    }

    @Transactional
    public Map<String, Object> moveRooms(HatiPrincipal admin, UUID targetBuildingId, Map<String, Object> body) {
        if (!admin.isAdmin()) throw ApiException.forbidden("forbidden", "Chỉ Admin được chuyển phòng vào tòa nhà.");
        BuildingEntity target = buildingRepo.findById(targetBuildingId)
                .orElseThrow(() -> ApiException.notFound("not_found", "Không tìm thấy tòa nhà."));
        boolean force = Boolean.TRUE.equals(body.get("force"));
        Object rawList = body.get("rooms");
        if (!(rawList instanceof List<?> items) || items.isEmpty()) {
            throw ApiException.badRequest("invalid", "Danh sách phòng trống.");
        }

        List<RoomEntity> existingInTarget = roomRepo.findByBuildingIdAndDeletedAtIsNullOrderByFloorAscUnitLabelAscCreatedAtDesc(target.getId());
        List<Map<String, Object>> results = new ArrayList<>();

        for (Object rawItem : items) {
            if (!(rawItem instanceof Map<?, ?> item)) continue;
            String idStr = trimOrNull(item.get("id"));
            if (idStr == null) continue;
            UUID roomId = UUID.fromString(idStr);
            RoomEntity room = roomRepo.findById(roomId).filter(r -> r.getDeletedAt() == null).orElse(null);
            if (room == null) {
                results.add(Map.of("id", roomId, "state", "error", "error", "not_found"));
                continue;
            }
            Integer floor = null;
            String floorStr = trimOrNull(item.get("floor"));
            if (floorStr != null) {
                try { floor = Integer.parseInt(floorStr); } catch (Exception ignored) {}
            }
            String unit = trimOrNull(item.get("unit"));
            String unitNorm = normalizeKey(unit);

            if (!force && !unitNorm.isEmpty()) {
                List<Map<String, Object>> clashes = existingInTarget.stream()
                        .filter(x -> !x.getId().equals(room.getId()) && unitNorm.equals(normalizeKey(x.getUnitLabel())))
                        .map(x -> Map.<String, Object>of("id", x.getId(), "code", x.getRoomCode()))
                        .toList();
                if (!clashes.isEmpty()) {
                    results.add(Map.of("id", roomId, "state", "unit_taken", "rooms", clashes));
                    continue;
                }
            }

            boolean sameBuilding = room.getBuildingId().equals(target.getId());
            boolean sameFloor = Objects.equals(room.getFloor(), floor);
            boolean sameUnit = Objects.equals(trimOrNull(room.getUnitLabel()), unit);
            if (sameBuilding && sameFloor && sameUnit) {
                results.add(Map.of("id", roomId, "state", "unchanged"));
                continue;
            }

            BuildingEntity prev = buildingRepo.findById(room.getBuildingId()).orElse(null);
            String state = sameBuilding ? "updated" : (prev != null && !prev.isSingleRoom() ? "moved" : "linked");
            room.setBuildingId(target.getId());
            room.setFloor(floor);
            room.setUnitLabel(unit);
            roomRepo.save(room);
            if (!sameBuilding) existingInTarget.add(room);
            results.add(Map.of("id", roomId, "state", state));
        }

        return Map.of("results", results);
    }

    @Transactional
    public Map<String, Object> unlinkRoom(HatiPrincipal admin, UUID buildingId, UUID roomId) {
        if (!admin.isAdmin()) throw ApiException.forbidden("forbidden", "Chỉ Admin được gỡ phòng khỏi tòa nhà.");
        BuildingEntity parent = buildingRepo.findById(buildingId)
                .orElseThrow(() -> ApiException.notFound("not_found", "Không tìm thấy tòa nhà."));
        RoomEntity room = roomRepo.findById(roomId).filter(r -> r.getDeletedAt() == null)
                .orElseThrow(() -> ApiException.notFound("not_found", "Không tìm thấy phòng."));
        if (!room.getBuildingId().equals(buildingId)) {
            return Map.of("state", "unchanged");
        }
        // Preserve 3NF: room must belong to a building row, so give it a dedicated single-room building record
        BuildingEntity solo = new BuildingEntity();
        solo.setCode("SR" + Math.abs(UUID.randomUUID().hashCode() % 900000 + 100000));
        solo.setName(room.getRoomName());
        solo.setSingleRoom(true);
        solo.setCity(parent.getCity());
        solo.setDistrict(parent.getDistrict());
        solo.setWard(parent.getWard());
        solo.setStreet(parent.getStreet());
        solo.setRealAddress(parent.getRealAddress());
        solo.setLandlordId(parent.getLandlordId());
        solo.setCreatedBy(admin.userId());
        solo = buildingRepo.save(solo);

        room.setBuildingId(solo.getId());
        room.setFloor(null);
        room.setUnitLabel(null);
        roomRepo.save(room);
        return Map.of("state", "unlinked");
    }

    public Map<String, Object> findDuplicates(HatiPrincipal admin) {
        if (!admin.isAdmin()) throw ApiException.forbidden("forbidden", "Chỉ Admin được kiểm tra trùng phòng.");
        List<RoomEntity> rooms = roomRepo.findByDeletedAtIsNullOrderByCreatedAtDesc();
        Map<UUID, BuildingEntity> buildings = new HashMap<>();
        buildingRepo.findAll().forEach(b -> buildings.put(b.getId(), b));

        // 1. Duplicate unit numbers inside same non-single-room building
        Map<String, List<RoomEntity>> byUnit = new LinkedHashMap<>();
        for (RoomEntity r : rooms) {
            BuildingEntity b = buildings.get(r.getBuildingId());
            if (b == null || b.isSingleRoom()) continue;
            String uNorm = normalizeKey(r.getUnitLabel());
            if (uNorm.isEmpty()) continue;
            byUnit.computeIfAbsent(b.getId() + "|" + uNorm, k -> new ArrayList<>()).add(r);
        }
        List<Map<String, Object>> unitDups = new ArrayList<>();
        for (List<RoomEntity> grp : byUnit.values()) {
            if (grp.size() < 2) continue;
            BuildingEntity b = buildings.get(grp.get(0).getBuildingId());
            unitDups.add(Map.of(
                    "building", Map.of("id", b.getId(), "code", b.getCode(), "name", b.getName()),
                    "unit", Objects.toString(grp.get(0).getUnitLabel(), ""),
                    "rooms", grp.stream().map(r -> dupRoomRow(r, b)).toList()
            ));
        }

        // 2. Same real address + same room name
        Map<String, List<RoomEntity>> byListing = new LinkedHashMap<>();
        for (RoomEntity r : rooms) {
            BuildingEntity b = buildings.get(r.getBuildingId());
            if (b == null) continue;
            String key = normalizeKey(b.getRealAddress()) + "|" + normalizeKey(r.getRoomName());
            if (key.equals("|")) continue;
            byListing.computeIfAbsent(key, k -> new ArrayList<>()).add(r);
        }
        List<Map<String, Object>> listingDups = new ArrayList<>();
        for (List<RoomEntity> grp : byListing.values()) {
            if (grp.size() < 2) continue;
            BuildingEntity b0 = buildings.get(grp.get(0).getBuildingId());
            listingDups.add(Map.of(
                    "real_address", b0 != null ? b0.getRealAddress() : "",
                    "name", grp.get(0).getRoomName(),
                    "rooms", grp.stream().map(r -> dupRoomRow(r, buildings.get(r.getBuildingId()))).toList()
            ));
        }
        return Map.of("unit", unitDups, "listing", listingDups);
    }

    public Map<String, Object> findSuggestions(HatiPrincipal admin) {
        if (!admin.isAdmin()) throw ApiException.forbidden("forbidden", "Chỉ Admin được xem gợi ý gom phòng.");
        List<BuildingEntity> allBuildings = buildingRepo.findAllByOrderByCreatedAtDesc();
        Map<UUID, BuildingEntity> buildingsById = new HashMap<>();
        Map<String, BuildingEntity> realByAddr = new HashMap<>();
        for (BuildingEntity b : allBuildings) {
            buildingsById.put(b.getId(), b);
            if (!b.isSingleRoom() && !b.isArchived()) {
                String k = normalizeKey(b.getRealAddress());
                if (!k.isEmpty()) realByAddr.putIfAbsent(k, b);
            }
        }

        Map<String, List<RoomEntity>> soloByAddr = new LinkedHashMap<>();
        for (RoomEntity r : roomRepo.findByDeletedAtIsNullOrderByCreatedAtDesc()) {
            BuildingEntity b = buildingsById.get(r.getBuildingId());
            if (b == null || !b.isSingleRoom()) continue;
            String k = normalizeKey(b.getRealAddress());
            if (k.isEmpty()) continue;
            soloByAddr.computeIfAbsent(k, x -> new ArrayList<>()).add(r);
        }

        List<Map<String, Object>> groups = new ArrayList<>();
        int totalRooms = 0;
        for (var e : soloByAddr.entrySet()) {
            BuildingEntity existing = realByAddr.get(e.getKey());
            if (existing == null && e.getValue().size() < 2) continue;
            BuildingEntity sample = buildingsById.get(e.getValue().get(0).getBuildingId());
            Map<String, Object> grp = new LinkedHashMap<>();
            grp.put("key", e.getKey());
            grp.put("count", e.getValue().size());
            grp.put("building", existing != null ? Map.of("id", existing.getId(), "code", existing.getCode(), "name", existing.getName()) : null);
            grp.put("real_address", sample != null ? sample.getRealAddress() : "");
            grp.put("location", sample != null ? Map.of("city", sample.getCity(), "district", sample.getDistrict(), "ward", sample.getWard(), "street", sample.getStreet()) : null);
            grp.put("rooms", e.getValue().stream().map(r -> Map.<String, Object>of(
                    "id", r.getId(),
                    "code", r.getRoomCode(),
                    "name", r.getRoomName(),
                    "status", r.getStatus(),
                    "approval", r.getApprovalStatus()
            )).toList());
            groups.add(grp);
            totalRooms += e.getValue().size();
        }
        return Map.of("total_groups", groups.size(), "total_rooms", totalRooms, "groups", groups);
    }

    private Map<String, Object> dupRoomRow(RoomEntity r, BuildingEntity b) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", r.getId());
        m.put("code", r.getRoomCode());
        m.put("floor", r.getFloor());
        m.put("unit", r.getUnitLabel());
        m.put("status", r.getStatus());
        m.put("approval", r.getApprovalStatus());
        m.put("price", r.getPrice());
        m.put("area", r.getArea());
        m.put("created_at", r.getCreatedAt());
        if (b != null && !b.isSingleRoom()) {
            m.put("building", Map.of("id", b.getId(), "code", b.getCode(), "name", b.getName()));
        } else {
            m.put("building", null);
        }
        return m;
    }

    private String normalizeKey(String raw) {
        if (raw == null || raw.isBlank()) return "";
        String decomposed = Normalizer.normalize(raw.toLowerCase().replace('đ', 'd'), Normalizer.Form.NFD);
        return decomposed.replaceAll("\\p{InCombiningDiacriticalMarks}+", "")
                .replaceAll("[^a-z0-9]+", " ")
                .trim();
    }

    @Transactional
    public void archiveBuilding(HatiPrincipal admin, UUID id, boolean archived) {
        if (!admin.isAdmin()) throw ApiException.forbidden("forbidden", "Chỉ Admin được thực hiện thao tác này.");
        BuildingEntity b = buildingRepo.findById(id).orElseThrow(() -> ApiException.notFound("not_found", "Không tìm thấy tòa nhà."));
        b.setArchived(archived);
        b.setRev(b.getRev() + 1);
        buildingRepo.save(b);
    }

    public List<Map<String, Object>> listLandlords() {
        return landlordRepo.findAllByOrderByFullNameAsc().stream().map(l -> Map.<String, Object>of(
                "id", l.getId(),
                "full_name", Objects.toString(l.getFullName(), ""),
                "phone", l.getPhone(),
                "zalo", Objects.toString(l.getZalo(), ""),
                "note", Objects.toString(l.getNote(), "")
        )).toList();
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

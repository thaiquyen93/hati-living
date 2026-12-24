package com.hatiliving.backend.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.hatiliving.backend.config.ApiException;
import com.hatiliving.backend.entity.*;
import com.hatiliving.backend.repository.*;
import com.hatiliving.backend.security.AuthPrincipalCache;
import com.hatiliving.backend.security.HatiPrincipal;
import com.hatiliving.backend.storage.MediaStorageService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.*;

@Service
public class WorkspaceContentService {
    private static final Set<String> BANNER_THEMES = Set.of("navy", "orange", "emerald", "slate", "sunset");

    private final NewsPostRepository newsRepo;
    private final NewsAckRepository ackRepo;
    private final NotificationRepository notifRepo;
    private final DisplaySettingRepository displayRepo;
    private final UserRepository userRepo;
    private final StaffBannerRepository bannerRepo;
    private final MediaStorageService storage;
    private final AuthPrincipalCache authCache;
    private final VisitRepository visitRepo;
    private final RoomRepository roomRepo;
    private final BuildingRepository buildingRepo;
    private final CustomerRepository customerRepo;
    private final ObjectMapper mapper;

    public WorkspaceContentService(NewsPostRepository newsRepo, NewsAckRepository ackRepo,
                                   NotificationRepository notifRepo, DisplaySettingRepository displayRepo,
                                   UserRepository userRepo, StaffBannerRepository bannerRepo,
                                   MediaStorageService storage, AuthPrincipalCache authCache,
                                   VisitRepository visitRepo, RoomRepository roomRepo,
                                   BuildingRepository buildingRepo, CustomerRepository customerRepo,
                                   ObjectMapper mapper) {
        this.newsRepo = newsRepo;
        this.ackRepo = ackRepo;
        this.notifRepo = notifRepo;
        this.displayRepo = displayRepo;
        this.userRepo = userRepo;
        this.bannerRepo = bannerRepo;
        this.storage = storage;
        this.authCache = authCache;
        this.visitRepo = visitRepo;
        this.roomRepo = roomRepo;
        this.buildingRepo = buildingRepo;
        this.customerRepo = customerRepo;
        this.mapper = mapper;
    }

    public Map<String, Object> listNews(HatiPrincipal actor, String area, boolean adminMode) {
        boolean isAdminView = adminMode && actor.isAdmin();
        Set<UUID> readIds = new HashSet<>();
        ackRepo.findByUserId(actor.userId()).forEach(a -> readIds.add(a.getPostId()));
        Map<UUID, Long> ackCounts = new HashMap<>();
        if (actor.isAdmin()) {
            for (Object[] row : ackRepo.countGroupedByPost()) {
                ackCounts.put((UUID) row[0], row[1] instanceof Number n ? n.longValue() : 0L);
            }
        }
        OffsetDateTime now = OffsetDateTime.now();

        List<Map<String, Object>> items = newsRepo.findAllByOrderByPinnedDescPriorityDescSortOrderAscCreatedAtDesc().stream()
                .filter(p -> {
                    if (isAdminView) return true;
                    if (!p.isEnabled()) return false;
                    if (p.getStartsAt() != null && p.getStartsAt().isAfter(now)) return false;
                    if (p.getEndsAt() != null && p.getEndsAt().isBefore(now)) return false;
                    List<String> roles = readList(p.getRolesJson());
                    if (!roles.contains(actor.role())) return false;
                    if (area == null || area.isBlank() || "all".equals(area)) return true;
                    return readList(p.getAreasJson()).contains(area);
                })
                .map(p -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("id", p.getId());
                    m.put("title", p.getTitle());
                    m.put("body", p.getBody());
                    m.put("kind", p.getKind());
                    m.put("layout", p.getLayout());
                    m.put("areas", readList(p.getAreasJson()));
                    m.put("roles", readList(p.getRolesJson()));
                    List<String> images = readList(p.getImagesJson());
                    m.put("images", images);
                    m.put("image_count", images.size());
                    m.put("pinned", p.isPinned());
                    m.put("priority", p.isPriority());
                    m.put("sort_order", p.getSortOrder());
                    m.put("enabled", p.isEnabled());
                    m.put("starts_at", p.getStartsAt());
                    m.put("ends_at", p.getEndsAt());
                    m.put("version", p.getVersion());
                    m.put("is_read", readIds.contains(p.getId()));
                    m.put("read_count", actor.isAdmin() ? ackCounts.getOrDefault(p.getId(), 0L) : null);
                    return m;
                }).toList();

        return Map.of("role", actor.role(), "items", items);
    }

    public Map<String, Object> getNewsDetail(HatiPrincipal actor, UUID id, boolean adminMode) {
        NewsPostEntity p = newsRepo.findById(id).orElseThrow(() -> ApiException.notFound("not_found", "Không tìm thấy bản tin."));
        if (!(adminMode && actor.isAdmin())) {
            List<String> roles = readList(p.getRolesJson());
            if (!p.isEnabled() || !roles.contains(actor.role())) {
                throw ApiException.forbidden("forbidden", "Bản tin không khả dụng.");
            }
        }
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", p.getId());
        m.put("title", p.getTitle());
        m.put("body", p.getBody());
        m.put("kind", p.getKind());
        m.put("layout", p.getLayout());
        m.put("areas", readList(p.getAreasJson()));
        m.put("roles", readList(p.getRolesJson()));
        m.put("images", readList(p.getImagesJson()));
        m.put("pinned", p.isPinned());
        m.put("priority", p.isPriority());
        m.put("sort_order", p.getSortOrder());
        m.put("enabled", p.isEnabled());
        m.put("starts_at", p.getStartsAt());
        m.put("ends_at", p.getEndsAt());
        m.put("version", p.getVersion());
        return m;
    }

    @Transactional
    public Map<String, Object> saveNews(HatiPrincipal admin, UUID id, Map<String, Object> body) {
        if (!admin.isAdmin()) throw ApiException.forbidden("forbidden", "Chỉ Admin được đăng bản tin.");
        NewsPostEntity p = id != null
                ? newsRepo.findById(id).orElseThrow(() -> ApiException.notFound("not_found", "Không tìm thấy bản tin."))
                : new NewsPostEntity();
        p.setTitle(String.valueOf(body.getOrDefault("title", "")).trim());
        p.setBody(String.valueOf(body.getOrDefault("body", "")));
        p.setKind("honor".equals(body.get("kind")) ? "honor" : "news");
        p.setLayout(Set.of("mixed", "image", "text").contains(String.valueOf(body.get("layout"))) ? String.valueOf(body.get("layout")) : "mixed");
        p.setAreasJson(writeList(body.get("areas")));
        p.setRolesJson(writeList(body.get("roles")));
        p.setImagesJson(writeList(body.get("images")));
        p.setPinned(Boolean.TRUE.equals(body.get("pinned")));
        p.setPriority(Boolean.TRUE.equals(body.get("priority")));
        p.setSortOrder(body.get("sort_order") instanceof Number n ? n.intValue() : 0);
        p.setEnabled(!Boolean.FALSE.equals(body.get("enabled")));
        if (id == null) {
            p.setCreatedBy(admin.userId());
        } else {
            p.setVersion(p.getVersion() + 1);
        }
        p = newsRepo.save(p);
        return Map.of("id", p.getId(), "version", p.getVersion());
    }

    @Transactional
    public Map<String, Object> ackNews(HatiPrincipal actor, UUID postId, boolean popup) {
        NewsAckEntity ack = new NewsAckEntity();
        ack.setPostId(postId);
        ack.setUserId(actor.userId());
        ack.setPopup(popup);
        ackRepo.save(ack);
        return Map.of("ok", true);
    }

    public Map<String, Object> listNotifications(HatiPrincipal actor) {
        List<NotificationEntity> notifs = notifRepo.findTop60ByUserIdOrderByCreatedAtDesc(actor.userId());
        Map<UUID, UUID> ticketIdByNotif = new HashMap<>();
        Set<UUID> visitIds = new HashSet<>();
        for (NotificationEntity n : notifs) {
            UUID vid = extractVisitTicketId(n.getHref());
            if (vid != null) {
                ticketIdByNotif.put(n.getId(), vid);
                visitIds.add(vid);
            }
        }
        Map<UUID, VisitEntity> visitsById = new HashMap<>();
        Set<UUID> userIdsToLoad = new HashSet<>();
        Set<UUID> roomIds = new HashSet<>();
        Set<UUID> customerIds = new HashSet<>();
        if (!visitIds.isEmpty()) {
            for (VisitEntity v : visitRepo.findAllById(visitIds)) {
                visitsById.put(v.getId(), v);
                if (v.getSalerId() != null) userIdsToLoad.add(v.getSalerId());
                if (v.getCancelledBy() != null) userIdsToLoad.add(v.getCancelledBy());
                if (v.getRoomId() != null) roomIds.add(v.getRoomId());
                if (v.getCustomerId() != null) customerIds.add(v.getCustomerId());
            }
        }
        Map<UUID, String> userNames = new HashMap<>();
        if (!userIdsToLoad.isEmpty()) {
            for (UserEntity u : userRepo.findAllById(userIdsToLoad)) {
                userNames.put(u.getId(), u.getFullName());
            }
        }
        Map<UUID, RoomEntity> roomsById = new HashMap<>();
        Set<UUID> buildingIds = new HashSet<>();
        if (!roomIds.isEmpty()) {
            for (RoomEntity r : roomRepo.findAllById(roomIds)) {
                roomsById.put(r.getId(), r);
                if (r.getBuildingId() != null) buildingIds.add(r.getBuildingId());
            }
        }
        Map<UUID, BuildingEntity> buildingsById = new HashMap<>();
        if (!buildingIds.isEmpty()) {
            for (BuildingEntity b : buildingRepo.findAllById(buildingIds)) {
                buildingsById.put(b.getId(), b);
            }
        }
        Map<UUID, CustomerEntity> customersById = new HashMap<>();
        if (!customerIds.isEmpty()) {
            for (CustomerEntity c : customerRepo.findAllById(customerIds)) {
                customersById.put(c.getId(), c);
            }
        }

        List<Map<String, Object>> items = notifs.stream()
                .map(n -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("id", n.getId());
                    m.put("title", n.getTitle());
                    m.put("body", n.getBody());
                    m.put("href", n.getHref());
                    m.put("read", n.isRead());
                    m.put("created_at", n.getCreatedAt());
                    UUID vid = ticketIdByNotif.get(n.getId());
                    if (vid != null) {
                        m.put("visit_id", vid);
                        VisitEntity v = visitsById.get(vid);
                        if (v != null) {
                            RoomEntity r = roomsById.get(v.getRoomId());
                            BuildingEntity b = r != null ? buildingsById.get(r.getBuildingId()) : null;
                            CustomerEntity c = customersById.get(v.getCustomerId());
                            boolean claimedByMe = actor.userId().equals(v.getSalerId());
                            boolean canSeeAcceptedDetails = actor.isAdmin()
                                    || (actor.isSaler() && claimedByMe && !"pending_claim".equals(v.getStatus()) && !"cancelled".equals(v.getStatus()));

                            m.put("visit_status", v.getStatus());
                            m.put("visit_code", v.getVisitCode());
                            m.put("visit_claimed_by_me", claimedByMe);
                            m.put("visit_public_address", VisitService.formatPublicAddress(b));
                            if (v.getSalerId() != null) {
                                m.put("visit_claimed_by", userNames.getOrDefault(v.getSalerId(), "Saler"));
                            }
                            if ("cancelled".equals(v.getStatus())) {
                                m.put("visit_cancelled_reason", v.getCancelledReason());
                                if (v.getCancelledBy() != null) {
                                    m.put("visit_cancelled_by_name", userNames.getOrDefault(v.getCancelledBy(), "Nhân viên"));
                                }
                            }
                            if (canSeeAcceptedDetails) {
                                m.put("visit_details", VisitService.buildAcceptedVisitDetails(v, r, b, c));
                            }
                        }
                    }
                    return m;
                }).toList();
        return Map.of("items", items, "unread", notifRepo.countByUserIdAndReadFalse(actor.userId()));
    }

    private UUID extractVisitTicketId(String href) {
        if (href == null || !href.contains("/visits?ticket=")) return null;
        int idx = href.indexOf("ticket=");
        if (idx < 0) return null;
        String raw = href.substring(idx + 7);
        int amp = raw.indexOf('&');
        if (amp >= 0) raw = raw.substring(0, amp);
        try {
            return UUID.fromString(raw.trim());
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    @Transactional
    public void markRead(HatiPrincipal actor, UUID id) {
        if (id != null) {
            notifRepo.findByIdAndUserId(id, actor.userId()).ifPresent(n -> {
                n.setRead(true);
                notifRepo.save(n);
            });
        } else {
            notifRepo.findTop60ByUserIdOrderByCreatedAtDesc(actor.userId()).stream()
                    .filter(n -> !n.isRead())
                    .forEach(n -> { n.setRead(true); notifRepo.save(n); });
        }
    }

    @Transactional
    public void deleteNews(HatiPrincipal admin, UUID id) {
        if (!admin.isAdmin()) throw ApiException.forbidden("forbidden", "Chỉ Admin được xóa bản tin.");
        NewsPostEntity p = newsRepo.findById(id)
                .orElseThrow(() -> ApiException.notFound("not_found", "Không tìm thấy bản tin."));
        newsRepo.delete(p);
    }

    public Map<String, Object> getAppearance(String keyInput) {
        String key = normalizeSettingKey(keyInput);
        DisplaySettingEntity d = displayRepo.findById(key).orElse(null);
        Object defaultValue = "room_display".equals(key) ? defaultRoomDisplay() : Map.of("theme", "default");
        return Map.of(
                "value", d != null ? parseObject(d.getValue()) : defaultValue,
                "rev", d != null ? d.getRev() : 1
        );
    }

    @Transactional
    public Map<String, Object> updateAppearance(HatiPrincipal admin, String keyInput, Object value) {
        if (!admin.isAdmin()) throw ApiException.forbidden("forbidden", "Chỉ Admin được sửa cấu hình hiển thị.");
        String key = normalizeSettingKey(keyInput);
        DisplaySettingEntity d = displayRepo.findById(key).orElseGet(DisplaySettingEntity::new);
        d.setKey(key);
        try {
            d.setValue(mapper.writeValueAsString(value));
        } catch (Exception e) {
            throw ApiException.badRequest("invalid", "Dữ liệu hiển thị không hợp lệ.");
        }
        d.setRev(d.getRev() + 1);
        d.setUpdatedBy(admin.userId());
        d = displayRepo.save(d);
        return Map.of("ok", true, "rev", d.getRev(), "value", parseObject(d.getValue()));
    }

    private String normalizeSettingKey(String raw) {
        if (raw == null || raw.isBlank()) return "display";
        String k = raw.trim().toLowerCase();
        return Set.of("display", "room_display").contains(k) ? k : "display";
    }

    private Map<String, Object> defaultRoomDisplay() {
        return Map.of(
                "ctv", Map.of("address", "street", "building", true, "unit", true, "code", true, "description", true, "move_in", true),
                "customer", Map.of("address", "street", "building", true, "unit", false, "code", true, "description", true, "move_in", true)
        );
    }

    @Transactional
    public Map<String, Object> updatePhone(HatiPrincipal actor, String phone) {
        UserEntity user = userRepo.findByIdForUpdate(actor.userId())
                .orElseThrow(() -> ApiException.notFound("not_found", "Không tìm thấy tài khoản."));
        String clean = phone == null || phone.trim().isEmpty() ? null : phone.trim();
        if (clean != null && !clean.matches("^[+0-9() .-]{6,24}$")) {
            throw ApiException.badRequest("invalid_phone", "Số điện thoại không hợp lệ.");
        }
        user.setPhone(clean);
        userRepo.save(user);
        authCache.evict(actor.userId());
        return Map.of("ok", true, "phone", Objects.toString(clean, ""));
    }

    public List<Map<String, Object>> listBanners(HatiPrincipal actor, boolean includeAll) {
        List<StaffBannerEntity> banners = (includeAll && actor.isAdmin())
                ? bannerRepo.findAllByOrderBySortOrderAscCreatedAtDesc()
                : bannerRepo.findByActiveTrueOrderBySortOrderAscCreatedAtDesc();
        return banners.stream().map(this::toBannerMap).toList();
    }

    @Transactional
    public Map<String, Object> createBanner(HatiPrincipal admin, Map<String, Object> body) {
        if (!admin.isAdmin()) throw ApiException.forbidden("forbidden", "Chỉ Admin được quản lý banner.");
        StaffBannerEntity b = new StaffBannerEntity();
        applyBannerFields(b, body, true);
        b.setCreatedBy(admin.userId());
        b = bannerRepo.save(b);
        return toBannerMap(b);
    }

    @Transactional
    public Map<String, Object> updateBanner(HatiPrincipal admin, UUID id, Map<String, Object> body) {
        if (!admin.isAdmin()) throw ApiException.forbidden("forbidden", "Chỉ Admin được quản lý banner.");
        StaffBannerEntity b = bannerRepo.findById(id)
                .orElseThrow(() -> ApiException.notFound("not_found", "Không tìm thấy banner."));
        applyBannerFields(b, body, false);
        b = bannerRepo.save(b);
        return toBannerMap(b);
    }

    @Transactional
    public void deleteBanner(HatiPrincipal admin, UUID id) {
        if (!admin.isAdmin()) throw ApiException.forbidden("forbidden", "Chỉ Admin được quản lý banner.");
        StaffBannerEntity b = bannerRepo.findById(id)
                .orElseThrow(() -> ApiException.notFound("not_found", "Không tìm thấy banner."));
        if (b.getImagePath() != null && !b.getImagePath().isBlank()) {
            try { storage.delete(b.getImagePath()); } catch (Exception ignored) {}
        }
        bannerRepo.delete(b);
    }

    private void applyBannerFields(StaffBannerEntity b, Map<String, Object> body, boolean isCreate) {
        if (isCreate || body.containsKey("title")) {
            String title = body.get("title") == null ? "" : String.valueOf(body.get("title")).trim();
            if (title.isEmpty() || title.length() > 140) {
                throw ApiException.badRequest("invalid_title", "Tiêu đề banner cần từ 1 đến 140 ký tự.");
            }
            b.setTitle(title);
        }
        if (body.containsKey("subtitle")) {
            String sub = body.get("subtitle") == null ? null : String.valueOf(body.get("subtitle")).trim();
            b.setSubtitle(sub == null || sub.isEmpty() ? null : sub.substring(0, Math.min(sub.length(), 300)));
        }
        if (body.containsKey("badge")) {
            String badge = body.get("badge") == null ? null : String.valueOf(body.get("badge")).trim();
            b.setBadge(badge == null || badge.isEmpty() ? null : badge.substring(0, Math.min(badge.length(), 50)));
        }
        if (body.containsKey("cta_label")) {
            String label = body.get("cta_label") == null ? null : String.valueOf(body.get("cta_label")).trim();
            b.setCtaLabel(label == null || label.isEmpty() ? null : label.substring(0, Math.min(label.length(), 60)));
        }
        if (body.containsKey("cta_href")) {
            String href = body.get("cta_href") == null ? null : String.valueOf(body.get("cta_href")).trim();
            if (href != null && !href.isEmpty()) {
                if (!href.startsWith("/") && !href.startsWith("https://")) {
                    throw ApiException.badRequest("invalid_href", "Đường dẫn nút bấm phải bắt đầu bằng / hoặc https://");
                }
                b.setCtaHref(href);
            } else {
                b.setCtaHref(null);
            }
        }
        if (body.containsKey("bg_theme")) {
            String theme = body.get("bg_theme") == null ? "navy" : String.valueOf(body.get("bg_theme")).trim().toLowerCase();
            b.setBgTheme(BANNER_THEMES.contains(theme) ? theme : "navy");
        }
        if (body.containsKey("sort_order") && body.get("sort_order") instanceof Number n) {
            b.setSortOrder(Math.max(0, n.intValue()));
        }
        if (body.containsKey("is_active") && body.get("is_active") instanceof Boolean active) {
            b.setActive(active);
        } else if (body.containsKey("active") && body.get("active") instanceof Boolean active) {
            b.setActive(active);
        }
    }

    public Map<String, Object> toBannerMap(StaffBannerEntity b) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", b.getId());
        m.put("title", b.getTitle());
        m.put("subtitle", b.getSubtitle());
        m.put("badge", b.getBadge());
        m.put("cta_label", b.getCtaLabel());
        m.put("cta_href", b.getCtaHref());
        m.put("bg_theme", b.getBgTheme());
        m.put("sort_order", b.getSortOrder());
        m.put("is_active", b.isActive());
        boolean hasImage = b.getImagePath() != null && !b.getImagePath().isBlank();
        m.put("has_image", hasImage);
        long v = b.getUpdatedAt() != null ? b.getUpdatedAt().toEpochSecond() : 0L;
        m.put("image_url", hasImage ? "/api/v1/media/banners/" + b.getId() + "?v=" + v : null);
        m.put("created_at", b.getCreatedAt());
        m.put("updated_at", b.getUpdatedAt());
        return m;
    }

    private List<String> readList(String raw) {
        if (raw == null || raw.isBlank()) return List.of();
        try {
            return mapper.readValue(raw, new TypeReference<>() {});
        } catch (Exception e) {
            return List.of();
        }
    }

    private String writeList(Object raw) {
        try {
            return mapper.writeValueAsString(raw == null ? List.of() : raw);
        } catch (Exception e) {
            return "[]";
        }
    }

    private Object parseObject(String raw) {
        try {
            return mapper.readValue(raw, Object.class);
        } catch (Exception e) {
            return Map.of();
        }
    }
}

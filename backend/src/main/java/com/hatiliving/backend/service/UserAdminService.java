package com.hatiliving.backend.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.hatiliving.backend.config.ApiException;
import com.hatiliving.backend.entity.*;
import com.hatiliving.backend.repository.*;
import com.hatiliving.backend.security.AuthPrincipalCache;
import com.hatiliving.backend.security.HatiPrincipal;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.time.OffsetDateTime;
import java.util.*;

@Service
public class UserAdminService {
    public static final Set<String> ALLOWED_PERMISSIONS = Set.of(
            "rooms.manage",
            "rooms.approve",
            "visits.manage",
            "finance.view",
            "finance.manage",
            "users.manage",
            "banners.manage",
            "news.manage"
    );

    private final UserRepository userRepo;
    private final AccountLockRepository lockRepo;
    private final StaffProfileRepository profileRepo;
    private final CommissionLevelRepository levelRepo;
    private final UserLevelHistoryRepository levelHistRepo;
    private final VisitRepository visitRepo;
    private final AuditLogRepository auditRepo;
    private final PasswordEncoder passwordEncoder;
    private final ObjectMapper mapper;
    private final AuthPrincipalCache authCache;

    public UserAdminService(UserRepository userRepo, AccountLockRepository lockRepo,
                            StaffProfileRepository profileRepo, CommissionLevelRepository levelRepo,
                            UserLevelHistoryRepository levelHistRepo, VisitRepository visitRepo,
                            AuditLogRepository auditRepo, PasswordEncoder passwordEncoder,
                            ObjectMapper mapper, AuthPrincipalCache authCache) {
        this.userRepo = userRepo;
        this.lockRepo = lockRepo;
        this.profileRepo = profileRepo;
        this.levelRepo = levelRepo;
        this.levelHistRepo = levelHistRepo;
        this.visitRepo = visitRepo;
        this.auditRepo = auditRepo;
        this.passwordEncoder = passwordEncoder;
        this.mapper = mapper;
        this.authCache = authCache;
    }

    public List<Map<String, Object>> listLevels(String role, boolean includeInactive) {
        List<CommissionLevelEntity> levels;
        if (role != null && !role.isBlank()) {
            levels = includeInactive
                    ? levelRepo.findAllByOrderByRoleAscSortOrderAsc().stream()
                            .filter(l -> role.trim().equals(l.getRole())).toList()
                    : levelRepo.findByRoleAndActiveTrueOrderBySortOrderAsc(role.trim());
        } else {
            levels = includeInactive
                    ? levelRepo.findAllByOrderByRoleAscSortOrderAsc()
                    : levelRepo.findByActiveTrueOrderByRoleAscSortOrderAsc();
        }
        Map<UUID, Long> usageCounts = new HashMap<>();
        if (includeInactive) {
            profileRepo.findAll().forEach(p -> usageCounts.merge(p.getLevelId(), 1L, Long::sum));
        }
        return levels.stream().map(l -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", l.getId());
            m.put("role", l.getRole());
            m.put("code", l.getCode());
            m.put("name", l.getName());
            m.put("sortOrder", l.getSortOrder());
            m.put("is_active", l.isActive());
            if (includeInactive) {
                m.put("staff_count", usageCounts.getOrDefault(l.getId(), 0L));
            }
            return m;
        }).toList();
    }

    @Transactional
    public Map<String, Object> createLevel(HatiPrincipal admin, String roleInput, String code,
                                           String name, Integer sortOrder, Boolean active) {
        String role = normalizeRole(roleInput);
        if (!"saler".equals(role) && !"ctv".equals(role)) {
            throw ApiException.badRequest("invalid_role", "Level chỉ áp dụng cho vai trò Saler hoặc CTV.");
        }
        String cleanCode = code == null ? "" : code.trim().toUpperCase();
        if (cleanCode.isEmpty() || cleanCode.length() > 24 || !cleanCode.matches("^[A-Z0-9_-]+$")) {
            throw ApiException.badRequest("invalid_code", "Mã Level chỉ gồm chữ in hoa, số, dấu - hoặc _ (tối đa 24 ký tự).");
        }
        if (levelRepo.existsByCodeIgnoreCase(cleanCode)) {
            throw ApiException.conflict("code_exists", "Mã Level này đã tồn tại.");
        }
        String cleanName = name == null ? "" : name.trim().replaceAll("\\s+", " ");
        if (cleanName.isEmpty() || cleanName.length() > 80) {
            throw ApiException.badRequest("invalid_name", "Tên Level không hợp lệ (1-80 ký tự).");
        }
        CommissionLevelEntity lvl = new CommissionLevelEntity();
        lvl.setRole(role);
        lvl.setCode(cleanCode);
        lvl.setName(cleanName);
        lvl.setSortOrder(sortOrder != null ? Math.max(0, sortOrder) : 0);
        lvl.setActive(active == null || active);
        lvl = levelRepo.save(lvl);

        saveAudit(admin.userId(), "commission_level", lvl.getId(), "level_create", null, null,
                Map.of("role", role, "code", cleanCode, "name", cleanName));
        authCache.evictAll();
        return Map.of("ok", true, "id", lvl.getId(), "code", lvl.getCode(), "name", lvl.getName(), "role", lvl.getRole());
    }

    @Transactional
    public Map<String, Object> updateLevel(HatiPrincipal admin, UUID levelId, String code,
                                           String name, Integer sortOrder, Boolean active) {
        CommissionLevelEntity lvl = levelRepo.findById(levelId)
                .orElseThrow(() -> ApiException.notFound("not_found", "Không tìm thấy cấp bậc."));
        Map<String, Object> oldVal = Map.of("code", lvl.getCode(), "name", lvl.getName(), "sort_order", lvl.getSortOrder(), "is_active", lvl.isActive());

        if (code != null && !code.trim().isEmpty()) {
            String cleanCode = code.trim().toUpperCase();
            if (cleanCode.length() > 24 || !cleanCode.matches("^[A-Z0-9_-]+$")) {
                throw ApiException.badRequest("invalid_code", "Mã Level không hợp lệ.");
            }
            if (levelRepo.existsByCodeIgnoreCaseAndIdNot(cleanCode, levelId)) {
                throw ApiException.conflict("code_exists", "Mã Level này đã tồn tại.");
            }
            lvl.setCode(cleanCode);
        }
        if (name != null && !name.trim().isEmpty()) {
            String cleanName = name.trim().replaceAll("\\s+", " ");
            if (cleanName.length() > 80) throw ApiException.badRequest("invalid_name", "Tên Level tối đa 80 ký tự.");
            lvl.setName(cleanName);
        }
        if (sortOrder != null) {
            lvl.setSortOrder(Math.max(0, sortOrder));
        }
        if (active != null) {
            lvl.setActive(active);
        }
        lvl = levelRepo.save(lvl);

        saveAudit(admin.userId(), "commission_level", lvl.getId(), "level_update", null, oldVal,
                Map.of("code", lvl.getCode(), "name", lvl.getName(), "sort_order", lvl.getSortOrder(), "is_active", lvl.isActive()));
        authCache.evictAll();
        return Map.of("ok", true);
    }

    @Transactional
    public void deleteLevel(HatiPrincipal admin, UUID levelId) {
        CommissionLevelEntity lvl = levelRepo.findById(levelId)
                .orElseThrow(() -> ApiException.notFound("not_found", "Không tìm thấy cấp bậc."));
        if (profileRepo.countByLevelId(levelId) > 0) {
            throw ApiException.conflict("level_in_use", "Cấp bậc đang có nhân sự sử dụng. Hãy chuyển cấp bậc nhân sự hoặc tắt trạng thái hoạt động.");
        }
        saveAudit(admin.userId(), "commission_level", lvl.getId(), "level_delete", null,
                Map.of("role", lvl.getRole(), "code", lvl.getCode(), "name", lvl.getName()), null);
        levelRepo.delete(lvl);
        authCache.evictAll();
    }

    public List<Map<String, Object>> listUsers(String roleFilter, String query) {
        Map<UUID, CommissionLevelEntity> levels = new HashMap<>();
        levelRepo.findAll().forEach(l -> levels.put(l.getId(), l));
        Map<UUID, StaffProfileEntity> profiles = new HashMap<>();
        profileRepo.findAll().forEach(p -> profiles.put(p.getUserId(), p));
        Set<UUID> lockedIds = new HashSet<>();
        lockRepo.findAll().forEach(l -> lockedIds.add(l.getUserId()));

        // Batched aggregate query — eliminates per-CTV N+1 round-trips
        Map<UUID, long[]> ctvStats = new HashMap<>();
        for (Object[] row : visitRepo.summarizeByCtv()) {
            UUID ctvId = (UUID) row[0];
            long total = row[1] instanceof Number n ? n.longValue() : 0L;
            long closed = row[2] instanceof Number n ? n.longValue() : 0L;
            ctvStats.put(ctvId, new long[]{total, closed});
        }

        String q = query == null ? "" : query.trim().toLowerCase();
        return userRepo.findByDeletedAtIsNullOrderByCreatedAtDesc().stream()
                .filter(u -> roleFilter == null || roleFilter.isBlank() || roleFilter.equals(u.getRole()))
                .filter(u -> q.isEmpty()
                        || u.getFullName().toLowerCase().contains(q)
                        || u.getEmail().toLowerCase().contains(q)
                        || u.getUserCode().toLowerCase().contains(q)
                        || (u.getPhone() != null && u.getPhone().toLowerCase().contains(q)))
                .map(u -> {
                    Map<String, Object> row = new LinkedHashMap<>();
                    row.put("id", u.getId());
                    row.put("code", u.getUserCode());
                    row.put("email", u.getEmail());
                    row.put("full_name", u.getFullName());
                    row.put("phone", u.getPhone());
                    row.put("role", u.getRole());
                    row.put("permissions", parsePermissions(u.getPermissionsJson()));
                    row.put("is_active", u.isActive());
                    row.put("locked", lockedIds.contains(u.getId()));
                    row.put("must_change", u.isMustChangePassword());
                    row.put("last_sign_in_at", u.getLastLoginAt());
                    row.put("created_at", u.getCreatedAt());

                    StaffProfileEntity sp = profiles.get(u.getId());
                    if (sp != null && levels.containsKey(sp.getLevelId())) {
                        CommissionLevelEntity cl = levels.get(sp.getLevelId());
                        row.put("level", Map.of("id", cl.getId(), "code", cl.getCode(), "name", cl.getName(), "role", cl.getRole()));
                    } else {
                        row.put("level", null);
                    }
                    if ("ctv".equals(u.getRole())) {
                        long[] st = ctvStats.getOrDefault(u.getId(), new long[]{0L, 0L});
                        row.put("visits_total", st[0]);
                        row.put("visits_closed", st[1]);
                    }
                    return row;
                }).toList();
    }

    @Transactional
    public Map<String, Object> createAccount(HatiPrincipal admin, String roleInput, String email,
                                             String fullName, String phone, UUID levelId,
                                             List<String> permissions, String initialPassword, String reason) {
        String role = normalizeRole(roleInput);
        if (role == null) throw ApiException.badRequest("invalid_kind", "Loại tài khoản không hợp lệ.");
        String cleanEmail = email == null ? "" : email.trim().toLowerCase();
        if (!cleanEmail.matches("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$") || cleanEmail.length() > 254) {
            throw ApiException.badRequest("invalid_email", "Email không hợp lệ.");
        }
        String cleanName = fullName == null ? "" : fullName.trim().replaceAll("\\s+", " ");
        if (cleanName.isEmpty() || cleanName.length() > 120) {
            throw ApiException.badRequest("invalid_name", "Họ tên không hợp lệ.");
        }
        if (userRepo.existsByEmailIgnoreCaseAndDeletedAtIsNull(cleanEmail)) {
            throw ApiException.conflict("email_exists", "Email này đã có tài khoản đăng nhập.");
        }

        boolean customPw = initialPassword != null && !initialPassword.isBlank();
        String chosenPassword;
        if (customPw) {
            chosenPassword = initialPassword.trim();
            int utf8Bytes = chosenPassword.getBytes(StandardCharsets.UTF_8).length;
            if (utf8Bytes < 8 || utf8Bytes > 72) {
                throw ApiException.badRequest("invalid_password", "Mật khẩu ban đầu cần từ 8 đến 72 ký tự.");
            }
        } else {
            chosenPassword = AuthService.generateTempPassword();
        }

        List<String> cleanPerms = sanitizePermissions(permissions);

        UserEntity user = new UserEntity();
        user.setUserCode(nextUserCode(role));
        user.setEmail(cleanEmail);
        user.setPasswordHash(passwordEncoder.encode(chosenPassword));
        user.setFullName(cleanName);
        user.setPhone(cleanPhone(phone));
        user.setRole(role);
        user.setPermissionsJson(writePermissions(cleanPerms));
        user.setActive(true);
        user.setMustChangePassword(!customPw);
        user = userRepo.saveAndFlush(user);

        if ("saler".equals(role) || "ctv".equals(role)) {
            CommissionLevelEntity lvl = resolveLevelForRole(role, levelId);
            StaffProfileEntity sp = new StaffProfileEntity();
            sp.setUserId(user.getId());
            sp.setLevelId(lvl.getId());
            sp.setUpdatedBy(admin.userId());
            sp.setChangeReason(reason != null && !reason.isBlank() ? reason.trim() : "Tạo tài khoản mới");
            profileRepo.save(sp);

            UserLevelHistoryEntity hist = new UserLevelHistoryEntity();
            hist.setUserId(user.getId());
            hist.setOldLevelId(null);
            hist.setNewLevelId(lvl.getId());
            hist.setChangedBy(admin.userId());
            hist.setReason(sp.getChangeReason());
            levelHistRepo.save(hist);
        }

        saveAudit(admin.userId(), "user", user.getId(), "account_create", reason, null,
                Map.of("email", cleanEmail, "role", role, "code", user.getUserCode(), "permissions", cleanPerms));

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("ok", true);
        result.put("id", user.getId());
        result.put("code", user.getUserCode());
        result.put("email", user.getEmail());
        result.put("full_name", user.getFullName());
        result.put("role", user.getRole());
        result.put("permissions", cleanPerms);
        result.put("temp_password", customPw ? null : chosenPassword);
        return result;
    }

    @Transactional
    public Map<String, Object> updateAccount(HatiPrincipal admin, UUID targetId, String fullName,
                                             String phone, String roleInput, List<String> permissions,
                                             Boolean active, UUID levelId, String reason) {
        UserEntity target = userRepo.findByIdForUpdate(targetId)
                .filter(u -> u.getDeletedAt() == null)
                .orElseThrow(() -> ApiException.notFound("not_found", "Không tìm thấy nhân sự."));

        boolean isSelf = target.getId().equals(admin.userId());
        String oldRole = target.getRole();
        boolean oldActive = target.isActive();
        String oldName = target.getFullName();
        String oldPhone = target.getPhone();
        List<String> oldPerms = parsePermissions(target.getPermissionsJson());

        String nextRole = oldRole;
        if (roleInput != null && !roleInput.isBlank()) {
            String normalized = normalizeRole(roleInput);
            if (normalized == null) {
                throw ApiException.badRequest("invalid_kind", "Vai trò không hợp lệ.");
            }
            nextRole = normalized;
        }

        boolean roleChanged = !nextRole.equals(oldRole);
        boolean nextActive = active != null ? active : oldActive;

        // Guard self and last active admin
        if (isSelf && roleChanged && !"admin".equals(nextRole)) {
            throw ApiException.badRequest("cannot_demote_self", "Không thể tự hạ quyền tài khoản Admin đang đăng nhập.");
        }
        if (isSelf && !nextActive) {
            throw ApiException.badRequest("cannot_lock_self", "Không thể tự khóa tài khoản đang đăng nhập.");
        }
        if ("admin".equals(oldRole) && oldActive && (!"admin".equals(nextRole) || !nextActive)) {
            if (userRepo.countByRoleAndActiveTrueAndDeletedAtIsNull("admin") <= 1) {
                throw ApiException.badRequest("last_admin", "Phải còn ít nhất 1 tài khoản Admin đang hoạt động.");
            }
        }

        if (fullName != null && !fullName.trim().isEmpty()) {
            target.setFullName(fullName.trim().replaceAll("\\s+", " "));
        }
        if (phone != null) {
            target.setPhone(cleanPhone(phone));
        }
        if (permissions != null) {
            target.setPermissionsJson(writePermissions(sanitizePermissions(permissions)));
        }

        // Handle DB trigger trg_staff_profiles_role_level ordering safely
        StaffProfileEntity existingProfile = profileRepo.findById(targetId).orElse(null);
        UUID prevLvl = existingProfile != null ? existingProfile.getLevelId() : null;
        if (roleChanged && existingProfile != null) {
            profileRepo.delete(existingProfile);
            profileRepo.flush();
            existingProfile = null;
        }

        target.setRole(nextRole);

        if (active != null && active != oldActive) {
            target.setActive(active);
            if (active) {
                lockRepo.deleteById(targetId);
            } else {
                AccountLockEntity lock = new AccountLockEntity();
                lock.setUserId(targetId);
                lock.setLockedBy(admin.userId());
                lock.setReason(reason != null ? reason.trim() : "Admin khóa tài khoản");
                lockRepo.save(lock);
            }
        }
        target = userRepo.saveAndFlush(target);

        if ("saler".equals(nextRole) || "ctv".equals(nextRole)) {
            boolean needProfile = existingProfile == null;
            if (needProfile || levelId != null) {
                UUID effectiveLevelId = levelId;
                // Only reuse levelId if it matches the target role
                if (effectiveLevelId != null) {
                    CommissionLevelEntity candidate = levelRepo.findById(effectiveLevelId).orElse(null);
                    if (candidate == null || !nextRole.equals(candidate.getRole())) {
                        effectiveLevelId = null;
                    }
                }
                CommissionLevelEntity lvl = resolveLevelForRole(nextRole, effectiveLevelId);
                StaffProfileEntity sp = existingProfile != null ? existingProfile : new StaffProfileEntity();
                sp.setUserId(targetId);
                sp.setLevelId(lvl.getId());
                sp.setUpdatedBy(admin.userId());
                sp.setChangeReason(reason != null && !reason.isBlank() ? reason.trim() : (roleChanged ? "Đổi vai trò & cấp bậc" : "Cập nhật cấp bậc"));
                profileRepo.save(sp);

                if (needProfile || !lvl.getId().equals(prevLvl)) {
                    UserLevelHistoryEntity hist = new UserLevelHistoryEntity();
                    hist.setUserId(targetId);
                    hist.setOldLevelId(prevLvl);
                    hist.setNewLevelId(lvl.getId());
                    hist.setChangedBy(admin.userId());
                    hist.setReason(sp.getChangeReason());
                    levelHistRepo.save(hist);
                }
            }
        }

        List<String> newPerms = parsePermissions(target.getPermissionsJson());
        saveAudit(admin.userId(), "user", targetId, "user_update", reason,
                Map.of("full_name", oldName, "phone", Objects.toString(oldPhone, ""), "role", oldRole, "is_active", oldActive, "permissions", oldPerms),
                Map.of("full_name", target.getFullName(), "phone", Objects.toString(target.getPhone(), ""), "role", target.getRole(), "is_active", target.isActive(), "permissions", newPerms));

        authCache.evict(targetId);
        return Map.of("ok", true);
    }

    @Transactional
    public void deleteAccount(HatiPrincipal admin, UUID targetId, String reason) {
        UserEntity target = userRepo.findByIdForUpdate(targetId)
                .filter(u -> u.getDeletedAt() == null)
                .orElseThrow(() -> ApiException.notFound("not_found", "Không tìm thấy tài khoản."));
        if (target.getId().equals(admin.userId())) {
            throw ApiException.badRequest("cannot_delete_self", "Không thể tự xóa tài khoản Admin đang đăng nhập.");
        }
        if ("admin".equals(target.getRole()) && target.isActive()
                && userRepo.countByRoleAndActiveTrueAndDeletedAtIsNull("admin") <= 1) {
            throw ApiException.badRequest("last_admin", "Phải còn ít nhất 1 tài khoản Admin đang hoạt động.");
        }

        String origEmail = target.getEmail();
        String origRole = target.getRole();
        String origName = target.getFullName();

        // Soft-delete preserves 3NF FK integrity for historical rooms/visits/deposits/payroll
        target.setDeletedAt(OffsetDateTime.now());
        target.setActive(false);
        target.setEmail("deleted." + target.getId().toString().substring(0, 8) + "@archived.hati.local");
        userRepo.save(target);

        AccountLockEntity lock = lockRepo.findById(targetId).orElseGet(AccountLockEntity::new);
        lock.setUserId(targetId);
        lock.setLockedBy(admin.userId());
        lock.setReason(reason != null && !reason.isBlank() ? reason.trim() : "Admin xóa tài khoản");
        lockRepo.save(lock);

        saveAudit(admin.userId(), "user", targetId, "account_deleted", reason,
                Map.of("email", origEmail, "full_name", origName, "role", origRole), null);

        authCache.evict(targetId);
    }

    @Transactional
    public Map<String, Object> resetPassword(HatiPrincipal admin, UUID targetId, String reason) {
        UserEntity target = userRepo.findByIdForUpdate(targetId)
                .filter(u -> u.getDeletedAt() == null)
                .orElseThrow(() -> ApiException.notFound("not_found", "Không tìm thấy nhân sự."));
        if (target.getId().equals(admin.userId()) || !target.isActive()) {
            throw ApiException.forbidden("protected_account", "Không thể đặt lại mật khẩu tạm cho tài khoản này.");
        }
        String tempPw = AuthService.generateTempPassword();
        target.setPasswordHash(passwordEncoder.encode(tempPw));
        target.setMustChangePassword(true);
        userRepo.save(target);

        saveAudit(admin.userId(), "user", targetId, "password_reset", reason, null,
                Map.of("email", target.getEmail()));

        authCache.evict(targetId);
        return Map.of("temp_password", tempPw, "email", target.getEmail(), "full_name", target.getFullName(), "code", target.getUserCode());
    }

    public List<Map<String, Object>> listAudit(int limit) {
        Map<UUID, UserEntity> users = new HashMap<>();
        userRepo.findAll().forEach(u -> users.put(u.getId(), u));
        return auditRepo.findAllByOrderByCreatedAtDesc(PageRequest.of(0, Math.min(Math.max(limit, 1), 100)))
                .stream().map(a -> {
                    UserEntity actor = a.getActorId() != null ? users.get(a.getActorId()) : null;
                    UserEntity target = "user".equals(a.getEntityType()) && a.getEntityId() != null ? users.get(a.getEntityId()) : null;
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("id", a.getId());
                    m.put("at", a.getCreatedAt());
                    m.put("action", a.getAction());
                    m.put("entity_type", a.getEntityType());
                    m.put("entity_id", a.getEntityId());
                    m.put("target", target != null ? target.getFullName() : null);
                    m.put("actor", actor != null ? actor.getFullName() : null);
                    m.put("actor_role", actor != null ? actor.getRole() : null);
                    m.put("reason", a.getReason());
                    m.put("old", parseJson(a.getOldData()));
                    m.put("new", parseJson(a.getNewData()));
                    return m;
                }).toList();
    }

    private CommissionLevelEntity resolveLevelForRole(String role, UUID levelId) {
        if (levelId != null) {
            CommissionLevelEntity lvl = levelRepo.findById(levelId)
                    .orElseThrow(() -> ApiException.badRequest("invalid_level", "Cấp bậc không tồn tại."));
            if (!role.equals(lvl.getRole()) || !lvl.isActive()) {
                throw ApiException.badRequest("level_role_mismatch", "Cấp bậc không phù hợp vai trò.");
            }
            return lvl;
        }
        return levelRepo.findFirstByRoleAndActiveTrueOrderBySortOrderAsc(role)
                .orElseThrow(() -> ApiException.badRequest("missing_level", "Chưa có cấp bậc mặc định cho vai trò " + role));
    }

    private List<String> sanitizePermissions(List<String> input) {
        if (input == null) return List.of();
        return input.stream()
                .filter(Objects::nonNull)
                .map(String::trim)
                .filter(ALLOWED_PERMISSIONS::contains)
                .distinct()
                .sorted()
                .toList();
    }

    private List<String> parsePermissions(String raw) {
        if (raw == null || raw.isBlank()) return List.of();
        try {
            return mapper.readValue(raw, new TypeReference<>() {});
        } catch (Exception e) {
            return List.of();
        }
    }

    private String writePermissions(List<String> perms) {
        try {
            return mapper.writeValueAsString(perms == null ? List.of() : perms);
        } catch (Exception e) {
            return "[]";
        }
    }

    private String normalizeRole(String raw) {
        if (raw == null) return null;
        return switch (raw.trim().toLowerCase()) {
            case "admin" -> "admin";
            case "saler", "staff" -> "saler";
            case "ctv", "partner" -> "ctv";
            default -> null;
        };
    }

    private String cleanPhone(String phone) {
        if (phone == null) return null;
        String clean = phone.trim();
        if (clean.isEmpty()) return null;
        if (clean.length() < 6 || clean.length() > 24 || !clean.matches("^[+0-9() .-]{6,24}$")) {
            throw ApiException.badRequest("invalid_phone", "Số điện thoại không hợp lệ.");
        }
        return clean;
    }

    private String nextUserCode(String role) {
        String prefix = switch (role) {
            case "admin" -> "ADM-";
            case "saler" -> "SL-";
            default -> "CTV-";
        };
        long count = userRepo.count() + 1;
        return prefix + String.format("%04d", count) + "-" + UUID.randomUUID().toString().substring(0, 3).toUpperCase();
    }

    private void saveAudit(UUID actorId, String entityType, UUID entityId, String action, String reason, Object oldVal, Object newVal) {
        try {
            AuditLogEntity log = new AuditLogEntity();
            log.setActorId(actorId);
            log.setEntityType(entityType);
            log.setEntityId(entityId);
            log.setAction(action);
            log.setReason(reason);
            log.setOldData(oldVal == null ? null : mapper.writeValueAsString(oldVal));
            log.setNewData(newVal == null ? null : mapper.writeValueAsString(newVal));
            auditRepo.save(log);
        } catch (Exception ignored) {
        }
    }

    private Object parseJson(String raw) {
        if (raw == null || raw.isBlank()) return null;
        try {
            return mapper.readValue(raw, Object.class);
        } catch (Exception e) {
            return raw;
        }
    }
}

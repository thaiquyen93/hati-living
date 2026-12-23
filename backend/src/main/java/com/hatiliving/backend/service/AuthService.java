package com.hatiliving.backend.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.hatiliving.backend.config.ApiException;
import com.hatiliving.backend.config.AppProperties;
import com.hatiliving.backend.entity.AuditLogEntity;
import com.hatiliving.backend.entity.StaffProfileEntity;
import com.hatiliving.backend.entity.UserEntity;
import com.hatiliving.backend.repository.*;
import com.hatiliving.backend.security.AuthPrincipalCache;
import com.hatiliving.backend.security.HatiPrincipal;
import com.hatiliving.backend.security.JwtService;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class AuthService {
    private static final String TEMP_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
    private static final SecureRandom RNG = new SecureRandom();

    private final UserRepository userRepo;
    private final AccountLockRepository lockRepo;
    private final StaffProfileRepository profileRepo;
    private final CommissionLevelRepository levelRepo;
    private final AuditLogRepository auditRepo;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final AppProperties props;
    private final AuthPrincipalCache authCache;
    private final ObjectMapper mapper;

    public AuthService(UserRepository userRepo, AccountLockRepository lockRepo,
                       StaffProfileRepository profileRepo, CommissionLevelRepository levelRepo,
                       AuditLogRepository auditRepo, PasswordEncoder passwordEncoder,
                       JwtService jwtService, AppProperties props,
                       AuthPrincipalCache authCache, ObjectMapper mapper) {
        this.userRepo = userRepo;
        this.lockRepo = lockRepo;
        this.profileRepo = profileRepo;
        this.levelRepo = levelRepo;
        this.auditRepo = auditRepo;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.props = props;
        this.authCache = authCache;
        this.mapper = mapper;
    }

    @Transactional
    public Map<String, Object> login(String email, String password, HttpServletResponse res) {
        String cleanEmail = email == null ? "" : email.trim().toLowerCase();
        UserEntity user = userRepo.findByEmailIgnoreCaseAndDeletedAtIsNull(cleanEmail)
                .orElseThrow(() -> ApiException.unauthorized("invalid_credentials", "Email hoặc mật khẩu không chính xác."));

        if (!user.isActive() || user.getDeletedAt() != null || lockRepo.existsById(user.getId())) {
            throw ApiException.unauthorized("invalid_credentials", "Email hoặc mật khẩu không chính xác.");
        }
        if (password == null || !passwordEncoder.matches(password, user.getPasswordHash())) {
            throw ApiException.unauthorized("invalid_credentials", "Email hoặc mật khẩu không chính xác.");
        }

        user.setLastLoginAt(OffsetDateTime.now());
        userRepo.save(user);
        authCache.evict(user.getId());

        String jwt = jwtService.sign(user.getId(), user.getEmail(), user.getRole());
        addSessionCookie(res, jwt, props.getJwt().getExpirationSeconds());
        Map<String, Object> payload = actorPayload(user);
        authCache.putMe(user.getId(), payload);
        return payload;
    }

    public void logout(HttpServletResponse res) {
        addSessionCookie(res, "", 0);
    }

    public Map<String, Object> me(HatiPrincipal principal) {
        Map<String, Object> cached = authCache.getMe(principal.userId());
        if (cached != null) return cached;
        UserEntity user = userRepo.findById(principal.userId())
                .orElseThrow(() -> ApiException.unauthorized("auth_required", "Không tìm thấy tài khoản."));
        if (!user.isActive() || user.getDeletedAt() != null || lockRepo.existsById(user.getId())) {
            authCache.evict(principal.userId());
            throw ApiException.unauthorized("auth_required", "Tài khoản đã bị khóa.");
        }
        Map<String, Object> payload = actorPayload(user);
        authCache.putMe(user.getId(), payload);
        return payload;
    }

    @Transactional
    public Map<String, Object> changePassword(HatiPrincipal principal, String currentPassword, String newPassword) {
        if (currentPassword == null || currentPassword.isEmpty()) {
            throw ApiException.badRequest("invalid_password", "Nhập mật khẩu hiện tại.");
        }
        if (newPassword == null || !newPassword.trim().equals(newPassword)) {
            throw ApiException.badRequest("invalid_password", "Mật khẩu không bắt đầu hoặc kết thúc bằng khoảng trắng.");
        }
        int utf8Bytes = newPassword.getBytes(StandardCharsets.UTF_8).length;
        if (utf8Bytes < 10 || utf8Bytes > 72) {
            throw ApiException.badRequest("invalid_password", "Mật khẩu mới cần từ 10 đến 72 byte.");
        }
        if (newPassword.equals(currentPassword)) {
            throw ApiException.badRequest("same_password", "Mật khẩu mới phải khác mật khẩu hiện tại.");
        }

        UserEntity user = userRepo.findByIdForUpdate(principal.userId())
                .orElseThrow(() -> ApiException.unauthorized("auth_required", "Phiên đăng nhập đã hết."));
        if (!passwordEncoder.matches(currentPassword, user.getPasswordHash())) {
            throw ApiException.badRequest("current_password_mismatch", "Mật khẩu hiện tại không đúng.");
        }

        user.setPasswordHash(passwordEncoder.encode(newPassword));
        boolean wasMustChange = user.isMustChangePassword();
        user.setMustChangePassword(false);
        userRepo.save(user);
        authCache.evict(user.getId());

        AuditLogEntity log = new AuditLogEntity();
        log.setEntityType("user");
        log.setEntityId(user.getId());
        log.setAction(wasMustChange ? "password_changed" : "self_password_change");
        log.setActorId(user.getId());
        auditRepo.save(log);

        return Map.of("ok", true, "mustChangePassword", false);
    }

    public Map<String, Object> actorPayload(UserEntity user) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", user.getId());
        m.put("userCode", user.getUserCode());
        m.put("email", user.getEmail());
        m.put("fullName", user.getFullName());
        m.put("phone", user.getPhone());
        m.put("role", user.getRole());
        m.put("active", user.isActive());
        m.put("mustChangePassword", user.isMustChangePassword());
        m.put("hasAvatar", user.getAvatarPath() != null && !user.getAvatarPath().isBlank());
        m.put("telegramLinked", user.getTelegramUserId() != null);
        m.put("telegramUsername", user.getTelegramUsername());
        m.put("permissions", parsePermissions(user.getPermissionsJson()));
        StaffProfileEntity profile = profileRepo.findById(user.getId()).orElse(null);
        if (profile != null) {
            levelRepo.findById(profile.getLevelId()).ifPresent(lvl -> m.put("level", Map.of(
                    "id", lvl.getId(),
                    "code", lvl.getCode(),
                    "name", lvl.getName(),
                    "role", lvl.getRole()
            )));
        }
        return m;
    }

    private List<String> parsePermissions(String raw) {
        if (raw == null || raw.isBlank()) return List.of();
        try {
            return mapper.readValue(raw, new TypeReference<>() {});
        } catch (Exception e) {
            return List.of();
        }
    }

    public static String generateTempPassword() {
        for (int attempt = 0; attempt < 100; attempt++) {
            StringBuilder raw = new StringBuilder(12);
            boolean up = false, lo = false, dg = false;
            for (int i = 0; i < 12; i++) {
                char c = TEMP_ALPHABET.charAt(RNG.nextInt(TEMP_ALPHABET.length()));
                if (c >= 'A' && c <= 'Z') up = true;
                else if (c >= 'a' && c <= 'z') lo = true;
                else dg = true;
                raw.append(c);
            }
            if (up && lo && dg) {
                return raw.substring(0, 4) + "-" + raw.substring(4, 8) + "-" + raw.substring(8, 12);
            }
        }
        throw new IllegalStateException("Failed to generate temporary password");
    }

    private void addSessionCookie(HttpServletResponse res, String value, long maxAge) {
        ResponseCookie cookie = ResponseCookie.from(props.getJwt().getCookieName(), value)
                .httpOnly(true)
                .secure(props.getJwt().isSecureCookie())
                .path("/")
                .maxAge(maxAge)
                .sameSite("Lax")
                .build();
        res.addHeader(HttpHeaders.SET_COOKIE, cookie.toString());
    }
}

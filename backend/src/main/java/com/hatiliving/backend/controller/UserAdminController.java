package com.hatiliving.backend.controller;

import com.hatiliving.backend.security.AuthUtils;
import com.hatiliving.backend.security.HatiPrincipal;
import com.hatiliving.backend.service.UserAdminService;
import org.springframework.web.bind.annotation.*;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
public class UserAdminController {
    private final UserAdminService userAdminService;

    public UserAdminController(UserAdminService userAdminService) {
        this.userAdminService = userAdminService;
    }

    @GetMapping("/levels")
    public List<Map<String, Object>> listLevels(@RequestParam(required = false) String role,
                                                @RequestParam(defaultValue = "false") boolean all) {
        HatiPrincipal actor = AuthUtils.requireRoles("admin", "saler", "ctv");
        return userAdminService.listLevels(role, all && actor.isAdmin());
    }

    @PostMapping("/levels")
    public Map<String, Object> createLevel(@RequestBody Map<String, Object> body) {
        HatiPrincipal admin = AuthUtils.requireRoles("admin");
        Integer sortOrder = body.get("sort_order") instanceof Number n ? n.intValue()
                : body.get("sortOrder") instanceof Number n2 ? n2.intValue() : 0;
        Boolean active = body.get("is_active") instanceof Boolean b ? b
                : body.get("active") instanceof Boolean b2 ? b2 : true;
        return userAdminService.createLevel(
                admin,
                stringOrNull(body.get("role")),
                stringOrNull(body.get("code")),
                stringOrNull(body.get("name")),
                sortOrder,
                active
        );
    }

    @PatchMapping("/levels/{id}")
    public Map<String, Object> updateLevel(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
        HatiPrincipal admin = AuthUtils.requireRoles("admin");
        Integer sortOrder = body.get("sort_order") instanceof Number n ? n.intValue()
                : body.get("sortOrder") instanceof Number n2 ? n2.intValue() : null;
        Boolean active = body.get("is_active") instanceof Boolean b ? b
                : body.get("active") instanceof Boolean b2 ? b2 : null;
        return userAdminService.updateLevel(
                admin,
                id,
                stringOrNull(body.get("code")),
                stringOrNull(body.get("name")),
                sortOrder,
                active
        );
    }

    @DeleteMapping("/levels/{id}")
    public Map<String, Object> deleteLevel(@PathVariable UUID id) {
        HatiPrincipal admin = AuthUtils.requireRoles("admin");
        userAdminService.deleteLevel(admin, id);
        return Map.of("ok", true);
    }

    @GetMapping("/users")
    public List<Map<String, Object>> listUsers(@RequestParam(required = false) String role,
                                               @RequestParam(required = false) String q) {
        AuthUtils.requireRoles("admin");
        return userAdminService.listUsers(role, q);
    }

    @PostMapping("/users")
    public Map<String, Object> createAccount(@RequestBody Map<String, Object> body) {
        HatiPrincipal admin = AuthUtils.requireRoles("admin");
        UUID levelId = body.get("level_id") != null && !String.valueOf(body.get("level_id")).isBlank()
                ? UUID.fromString(String.valueOf(body.get("level_id"))) : null;
        return userAdminService.createAccount(
                admin,
                stringOrNull(body.get("role")) != null ? stringOrNull(body.get("role")) : stringOrNull(body.get("kind")),
                stringOrNull(body.get("email")),
                stringOrNull(body.get("full_name")),
                stringOrNull(body.get("phone")),
                levelId,
                readStringList(body.get("permissions")),
                stringOrNull(body.get("password")),
                stringOrNull(body.get("reason"))
        );
    }

    @PatchMapping("/users/{id}")
    public Map<String, Object> updateAccount(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
        HatiPrincipal admin = AuthUtils.requireRoles("admin");
        UUID levelId = body.get("level_id") != null && !String.valueOf(body.get("level_id")).isBlank()
                ? UUID.fromString(String.valueOf(body.get("level_id"))) : null;
        Boolean active = body.get("active") instanceof Boolean b ? b
                : body.get("is_active") instanceof Boolean b2 ? b2 : null;
        List<String> permissions = body.containsKey("permissions") ? readStringList(body.get("permissions")) : null;
        return userAdminService.updateAccount(
                admin,
                id,
                stringOrNull(body.get("full_name")),
                body.containsKey("phone") ? String.valueOf(body.get("phone") == null ? "" : body.get("phone")) : null,
                stringOrNull(body.get("role")),
                permissions,
                active,
                levelId,
                stringOrNull(body.get("reason"))
        );
    }

    @DeleteMapping("/users/{id}")
    public Map<String, Object> deleteAccount(@PathVariable UUID id, @RequestParam(required = false) String reason) {
        HatiPrincipal admin = AuthUtils.requireRoles("admin");
        userAdminService.deleteAccount(admin, id, reason);
        return Map.of("ok", true);
    }

    @PostMapping("/users/{id}/reset-password")
    public Map<String, Object> resetPassword(@PathVariable UUID id, @RequestBody(required = false) Map<String, Object> body) {
        HatiPrincipal admin = AuthUtils.requireRoles("admin");
        return userAdminService.resetPassword(admin, id, body != null ? stringOrNull(body.get("reason")) : null);
    }

    @GetMapping("/users/audit")
    public List<Map<String, Object>> auditLogs(@RequestParam(defaultValue = "40") int limit) {
        AuthUtils.requireRoles("admin");
        return userAdminService.listAudit(limit);
    }

    private String stringOrNull(Object raw) {
        if (raw == null) return null;
        String s = String.valueOf(raw).trim();
        return s.isEmpty() ? null : s;
    }

    private List<String> readStringList(Object raw) {
        if (!(raw instanceof List<?> list)) return List.of();
        List<String> out = new ArrayList<>();
        for (Object item : list) {
            if (item != null) out.add(String.valueOf(item));
        }
        return out;
    }
}

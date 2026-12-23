package com.hatiliving.backend.controller;

import com.hatiliving.backend.security.AuthUtils;
import com.hatiliving.backend.service.WorkspaceContentService;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
public class WorkspaceController {
    private final WorkspaceContentService workspaceService;

    public WorkspaceController(WorkspaceContentService workspaceService) {
        this.workspaceService = workspaceService;
    }

    @GetMapping("/news")
    public Map<String, Object> listNews(@RequestParam(defaultValue = "all") String area,
                                        @RequestParam(defaultValue = "false") boolean admin) {
        return workspaceService.listNews(AuthUtils.current(), area, admin);
    }

    @GetMapping("/news/{id}")
    public Map<String, Object> newsDetail(@PathVariable UUID id, @RequestParam(defaultValue = "false") boolean admin) {
        return workspaceService.getNewsDetail(AuthUtils.current(), id, admin);
    }

    @PostMapping("/news")
    public Map<String, Object> createNews(@RequestBody Map<String, Object> body) {
        UUID id = body.get("id") != null && !String.valueOf(body.get("id")).isBlank()
                ? UUID.fromString(String.valueOf(body.get("id"))) : null;
        return workspaceService.saveNews(AuthUtils.requireRoles("admin"), id, body);
    }

    @PostMapping("/news/{id}/ack")
    public Map<String, Object> ackNews(@PathVariable UUID id, @RequestBody(required = false) Map<String, Object> body) {
        boolean popup = body != null && Boolean.TRUE.equals(body.get("popup"));
        return workspaceService.ackNews(AuthUtils.current(), id, popup);
    }

    @GetMapping("/notifications")
    public Map<String, Object> listNotifications() {
        return workspaceService.listNotifications(AuthUtils.current());
    }

    @PostMapping("/notifications/{id}/read")
    public Map<String, Object> readOne(@PathVariable UUID id) {
        workspaceService.markRead(AuthUtils.current(), id);
        return Map.of("ok", true);
    }

    @PostMapping("/notifications/read-all")
    public Map<String, Object> readAll() {
        workspaceService.markRead(AuthUtils.current(), null);
        return Map.of("ok", true);
    }

    @DeleteMapping("/news/{id}")
    public Map<String, Object> deleteNews(@PathVariable UUID id) {
        workspaceService.deleteNews(AuthUtils.requireRoles("admin"), id);
        return Map.of("ok", true);
    }

    @GetMapping("/appearance")
    public Map<String, Object> getAppearance(@RequestParam(defaultValue = "display") String key) {
        AuthUtils.current();
        return workspaceService.getAppearance(key);
    }

    @PutMapping("/appearance")
    public Map<String, Object> updateAppearance(@RequestParam(defaultValue = "display") String key,
                                                @RequestBody Map<String, Object> body) {
        return workspaceService.updateAppearance(AuthUtils.requireRoles("admin"), key, body.getOrDefault("value", body));
    }

    @PatchMapping("/profile/phone")
    public Map<String, Object> updatePhone(@RequestBody Map<String, String> body) {
        return workspaceService.updatePhone(AuthUtils.current(), body.get("phone"));
    }

    @GetMapping("/banners")
    public java.util.List<Map<String, Object>> listBanners(@RequestParam(defaultValue = "false") boolean all) {
        return workspaceService.listBanners(AuthUtils.current(), all);
    }

    @PostMapping("/banners")
    public Map<String, Object> createBanner(@RequestBody Map<String, Object> body) {
        return workspaceService.createBanner(AuthUtils.requireRoles("admin"), body);
    }

    @PatchMapping("/banners/{id}")
    public Map<String, Object> updateBanner(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
        return workspaceService.updateBanner(AuthUtils.requireRoles("admin"), id, body);
    }

    @DeleteMapping("/banners/{id}")
    public Map<String, Object> deleteBanner(@PathVariable UUID id) {
        workspaceService.deleteBanner(AuthUtils.requireRoles("admin"), id);
        return Map.of("ok", true);
    }
}

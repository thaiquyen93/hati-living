package com.hatiliving.backend.controller;

import com.hatiliving.backend.security.AuthUtils;
import com.hatiliving.backend.service.RoomService;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/rooms")
public class RoomController {
    private final RoomService roomService;

    public RoomController(RoomService roomService) {
        this.roomService = roomService;
    }

    @GetMapping
    public List<Map<String, Object>> list(@RequestParam(required = false) String status,
                                          @RequestParam(required = false) String approval,
                                          @RequestParam(required = false) String district,
                                          @RequestParam(required = false) String design,
                                          @RequestParam(required = false) String q,
                                          @RequestParam(defaultValue = "false") boolean mine) {
        return roomService.listCatalog(AuthUtils.current(), status, approval, district, design, q, mine);
    }

    @GetMapping("/{id}")
    public Map<String, Object> detail(@PathVariable UUID id) {
        return roomService.getRoomDetail(AuthUtils.current(), id);
    }

    @PostMapping
    public Map<String, Object> create(@RequestBody Map<String, Object> body) {
        return roomService.submitRoom(AuthUtils.requireRoles("admin", "saler", "ctv"), body);
    }

    @PatchMapping("/{id}")
    public Map<String, Object> update(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
        return roomService.updateRoom(AuthUtils.requireRoles("admin"), id, body);
    }

    @PatchMapping("/{id}/private")
    public Map<String, Object> updatePrivate(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
        return roomService.updatePrivateDetails(AuthUtils.requireRoles("admin"), id, body);
    }

    @PostMapping("/{id}/verify")
    public Map<String, Object> verify(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
        return roomService.verifyRoom(AuthUtils.requireRoles("admin"), id, String.valueOf(body.getOrDefault("status", "")));
    }

    @PostMapping("/{id}/review")
    public Map<String, Object> review(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
        return roomService.reviewRoom(
                AuthUtils.requireRoles("admin"),
                id,
                String.valueOf(body.getOrDefault("decision", "")),
                body.get("reason") != null ? String.valueOf(body.get("reason")) : null
        );
    }

    @PostMapping("/{id}/delete-request")
    public Map<String, Object> deleteRequest(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
        return roomService.requestDelete(
                AuthUtils.requireRoles("admin", "saler"),
                id,
                String.valueOf(body.getOrDefault("reason", ""))
        );
    }

    @GetMapping("/deletions")
    public Map<String, Object> deletions() {
        return roomService.listDeletionQueue(AuthUtils.requireRoles("admin", "saler"));
    }

    @PostMapping("/deletions/{id}/decide")
    public Map<String, Object> decideDeletion(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
        return roomService.decideDelete(
                AuthUtils.requireRoles("admin"),
                id,
                String.valueOf(body.getOrDefault("action", "")),
                body.get("reason") != null ? String.valueOf(body.get("reason")) : null
        );
    }
}

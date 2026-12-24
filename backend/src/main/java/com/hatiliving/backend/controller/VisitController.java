package com.hatiliving.backend.controller;

import com.hatiliving.backend.config.ApiException;
import com.hatiliving.backend.security.AuthUtils;
import com.hatiliving.backend.service.VisitService;
import org.springframework.web.bind.annotation.*;

import java.time.OffsetDateTime;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/visits")
public class VisitController {
    private final VisitService visitService;

    public VisitController(VisitService visitService) {
        this.visitService = visitService;
    }

    @GetMapping
    public Map<String, Object> list() {
        return visitService.listVisits(AuthUtils.current());
    }

    @PostMapping
    public Map<String, Object> create(@RequestBody Map<String, Object> body) {
        UUID roomId = UUID.fromString(String.valueOf(body.get("room_id")));
        OffsetDateTime startsAt;
        try {
            startsAt = OffsetDateTime.parse(String.valueOf(body.get("scheduled_at")));
        } catch (Exception e) {
            throw ApiException.badRequest("invalid", "Thời gian xem phòng không hợp lệ.");
        }
        Boolean claimSelf = body.get("claim_self") instanceof Boolean b ? b : null;
        return visitService.createVisit(
                AuthUtils.current(),
                roomId,
                String.valueOf(body.getOrDefault("customer_name", "")),
                String.valueOf(body.getOrDefault("customer_phone", "")),
                startsAt,
                body.get("note") != null ? String.valueOf(body.get("note")) : null,
                claimSelf
        );
    }

    @PostMapping("/{id}/claim")
    public Map<String, Object> claim(@PathVariable UUID id) {
        return visitService.claimVisit(AuthUtils.requireRoles("admin", "saler"), id);
    }

    @PatchMapping("/{id}/outcome")
    public Map<String, Object> outcome(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
        return visitService.recordOutcome(
                AuthUtils.current(),
                id,
                String.valueOf(body.getOrDefault("outcome", "")),
                body.get("note") != null ? String.valueOf(body.get("note")) : null
        );
    }

    @PostMapping("/{id}/reassign")
    public Map<String, Object> reassign(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
        return visitService.reassignSaler(
                AuthUtils.requireRoles("admin"),
                id,
                UUID.fromString(String.valueOf(body.get("saler_id")))
        );
    }

    @PostMapping("/{id}/renew")
    public Map<String, Object> renew(@PathVariable UUID id, @RequestBody(required = false) Map<String, Object> body) {
        OffsetDateTime newStartsAt = null;
        if (body != null && body.get("scheduled_at") != null && !String.valueOf(body.get("scheduled_at")).isBlank()) {
            try {
                newStartsAt = OffsetDateTime.parse(String.valueOf(body.get("scheduled_at")));
            } catch (Exception e) {
                throw ApiException.badRequest("invalid", "Thời gian xem phòng không hợp lệ.");
            }
        }
        return visitService.renewVisit(AuthUtils.requireRoles("admin"), id, newStartsAt);
    }

    @DeleteMapping("/{id}")
    public Map<String, Object> delete(@PathVariable UUID id) {
        return visitService.deleteVisit(AuthUtils.requireRoles("admin"), id);
    }
}

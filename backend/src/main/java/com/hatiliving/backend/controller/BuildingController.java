package com.hatiliving.backend.controller;

import com.hatiliving.backend.security.AuthUtils;
import com.hatiliving.backend.service.BuildingService;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
public class BuildingController {
    private final BuildingService buildingService;

    public BuildingController(BuildingService buildingService) {
        this.buildingService = buildingService;
    }

    @GetMapping("/buildings")
    public Map<String, Object> list(@RequestParam(required = false) String q,
                                    @RequestParam(defaultValue = "false") boolean archived) {
        return buildingService.listBuildings(AuthUtils.requireRoles("admin", "saler", "ctv"), q, archived);
    }

    @GetMapping("/buildings/search-rooms")
    public Map<String, Object> searchRooms(@RequestParam(required = false) String q) {
        return buildingService.searchRoomsForLinking(AuthUtils.requireRoles("admin"), q);
    }

    @GetMapping("/buildings/duplicates")
    public Map<String, Object> duplicates() {
        return buildingService.findDuplicates(AuthUtils.requireRoles("admin"));
    }

    @GetMapping("/buildings/suggestions")
    public Map<String, Object> suggestions() {
        return buildingService.findSuggestions(AuthUtils.requireRoles("admin"));
    }

    @GetMapping("/buildings/{id}")
    public Map<String, Object> detail(@PathVariable UUID id) {
        return buildingService.getBuildingDetail(AuthUtils.requireRoles("admin", "saler", "ctv"), id);
    }

    @PostMapping("/buildings")
    public Map<String, Object> create(@RequestBody Map<String, Object> body) {
        return buildingService.createOrUpdateBuilding(AuthUtils.requireRoles("admin"), null, body);
    }

    @PatchMapping("/buildings/{id}")
    public Map<String, Object> update(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
        return buildingService.createOrUpdateBuilding(AuthUtils.requireRoles("admin"), id, body);
    }

    @PatchMapping("/buildings/{id}/code")
    public Map<String, Object> setCode(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
        return buildingService.setCode(AuthUtils.requireRoles("admin"), id, String.valueOf(body.getOrDefault("code", "")));
    }

    @PostMapping("/buildings/{id}/rooms/move")
    public Map<String, Object> moveRooms(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
        return buildingService.moveRooms(AuthUtils.requireRoles("admin"), id, body);
    }

    @PostMapping("/buildings/{id}/rooms/{roomId}/unlink")
    public Map<String, Object> unlinkRoom(@PathVariable UUID id, @PathVariable UUID roomId) {
        return buildingService.unlinkRoom(AuthUtils.requireRoles("admin"), id, roomId);
    }

    @PostMapping("/buildings/{id}/archive")
    public Map<String, Object> archive(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
        boolean archived = Boolean.TRUE.equals(body.get("archived"));
        buildingService.archiveBuilding(AuthUtils.requireRoles("admin"), id, archived);
        return Map.of("ok", true);
    }

    @GetMapping("/landlords")
    public List<Map<String, Object>> landlords() {
        AuthUtils.requireRoles("admin");
        return buildingService.listLandlords();
    }
}

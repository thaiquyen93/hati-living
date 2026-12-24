package com.hatiliving.backend;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.hatiliving.backend.entity.*;
import com.hatiliving.backend.repository.*;
import com.hatiliving.backend.service.TelegramInboundService;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class HatiBackendIntegrationTest {

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper mapper;
    @Autowired UserRepository userRepo;
    @Autowired CommissionLevelRepository levelRepo;
    @Autowired TelegramOutboxRepository outboxRepo;
    @Autowired BotChatRepository botChatRepo;
    @Autowired TelegramInviteLinkRepository inviteRepo;
    @Autowired VisitRepository visitRepo;
    @Autowired TelegramInboundService telegramInboundService;
    @Autowired PasswordEncoder passwordEncoder;

    private String adminEmail = "admin.test@hati.local";

    @BeforeEach
    void ensureAdmin() {
        if (userRepo.findByEmailIgnoreCase(adminEmail).isEmpty()) {
            UserEntity admin = new UserEntity();
            admin.setUserCode("ADM-900");
            admin.setEmail(adminEmail);
            admin.setPasswordHash(passwordEncoder.encode("AdminPass#2027"));
            admin.setFullName("Test Admin");
            admin.setRole("admin");
            admin.setActive(true);
            admin.setMustChangePassword(false);
            userRepo.save(admin);
        }
    }

    private Cookie loginCookie(String email, String password) throws Exception {
        MvcResult res = mvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("email", email, "password", password))))
                .andExpect(status().isOk())
                .andReturn();
        Cookie cookie = res.getResponse().getCookie("hati_session");
        assertThat(cookie).isNotNull();
        return cookie;
    }

    @Test
    void full3ActorFlow_RoomUpload_CtvTicket_SalerClaim_DepositApproval_And_LevelPayroll() throws Exception {
        Cookie adminCookie = loginCookie(adminEmail, "AdminPass#2027");

        // 1. Admin creates a Saler and a CTV with auto temp passwords + mustChangePassword enforced
        List<CommissionLevelEntity> salerLevels = levelRepo.findByRoleAndActiveTrueOrderBySortOrderAsc("saler");
        List<CommissionLevelEntity> ctvLevels = levelRepo.findByRoleAndActiveTrueOrderBySortOrderAsc("ctv");
        CommissionLevelEntity salerL2 = salerLevels.stream().filter(l -> "SL-L2".equals(l.getCode())).findFirst().orElseThrow();
        CommissionLevelEntity ctvL1 = ctvLevels.get(0);

        JsonNode salerCreated = mapper.readTree(mvc.perform(post("/api/v1/users").cookie(adminCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "role", "saler",
                                "email", "saler.e2e@hati.local",
                                "full_name", "Saler E2E",
                                "phone", "0901112233",
                                "level_id", salerL2.getId()
                        ))))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
        String salerTempPw = salerCreated.get("temp_password").asText();

        JsonNode ctvCreated = mapper.readTree(mvc.perform(post("/api/v1/users").cookie(adminCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "role", "ctv",
                                "email", "ctv.e2e@hati.local",
                                "full_name", "CTV E2E",
                                "phone", "0902223344",
                                "level_id", ctvL1.getId()
                        ))))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
        String ctvTempPw = ctvCreated.get("temp_password").asText();

        // Saler with temporary password is blocked from business APIs until password changed
        Cookie salerCookie = loginCookie("saler.e2e@hati.local", salerTempPw);
        mvc.perform(get("/api/v1/rooms").cookie(salerCookie))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("must_change_password"));

        mvc.perform(post("/api/v1/auth/change-password").cookie(salerCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "currentPassword", salerTempPw,
                                "newPassword", "SalerNewPass#2027"
                        ))))
                .andExpect(status().isOk());

        // CTV changes temporary password too
        Cookie ctvCookie = loginCookie("ctv.e2e@hati.local", ctvTempPw);
        mvc.perform(post("/api/v1/auth/change-password").cookie(ctvCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "currentPassword", ctvTempPw,
                                "newPassword", "CtvNewPass#2027"
                        ))))
                .andExpect(status().isOk());

        // 2. Saler uploads a room (auto room_code, private real_address hidden from CTV) + photo
        JsonNode roomCreated = mapper.readTree(mvc.perform(post("/api/v1/rooms").cookie(salerCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "room_name", "Studio E2E Bình Thạnh",
                                "price", 6000000,
                                "design", "studio",
                                "district", "Bình Thạnh",
                                "ward", "Phường 25",
                                "street", "100 Võ Oanh",
                                "real_address", "100/8A Võ Oanh, Hẻm VIP"
                        ))))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
        UUID roomId = UUID.fromString(roomCreated.get("id").asText());
        assertThat(roomCreated.get("room_code").asText()).startsWith("HT-");

        MockMultipartFile jpg = new MockMultipartFile("file", "room.jpg", "image/jpeg", new byte[]{1, 2, 3, 4});
        mvc.perform(multipart("/api/v1/media/rooms/" + roomId).file(jpg).param("cover", "true").cookie(salerCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.media_type").value("image"));

        // CTV cannot see unapproved room yet
        mvc.perform(get("/api/v1/rooms/" + roomId).cookie(ctvCookie))
                .andExpect(status().isForbidden());

        // Admin approves room
        mvc.perform(post("/api/v1/rooms/" + roomId + "/review").cookie(adminCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("decision", "approved"))))
                .andExpect(status().isOk());

        // CTV can now view room, sees images & street, but real_address & private_details are hidden
        JsonNode ctvRoom = mapper.readTree(mvc.perform(get("/api/v1/rooms/" + roomId).cookie(ctvCookie))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
        assertThat(ctvRoom.has("real_address")).isFalse();
        assertThat(ctvRoom.has("private_details")).isFalse();
        assertThat(ctvRoom.get("images")).hasSize(1);

        // 3. CTV creates viewing ticket -> outbox ticket created -> Saler claims atomically
        JsonNode visitRes = mapper.readTree(mvc.perform(post("/api/v1/visits").cookie(ctvCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "room_id", roomId,
                                "customer_name", "Nguyễn Văn Khách",
                                "customer_phone", "0988777666",
                                "scheduled_at", OffsetDateTime.now().plusHours(4).toString(),
                                "note", "Khách thích phòng có ban công"
                        ))))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
        UUID visitId = UUID.fromString(visitRes.get("id").asText());
        String visitCode = visitRes.get("visit_code").asText();
        assertThat(visitRes.get("status").asText()).isEqualTo("pending_claim");
        assertThat(outboxRepo.findTopByVisitIdOrderByIdDesc(visitId)).isPresent();

        // All active roles (admin, saler, ctv) receive the new visit ticket notification
        for (Cookie roleCookie : List.of(adminCookie, salerCookie, ctvCookie)) {
            String notifs = mvc.perform(get("/api/v1/notifications").cookie(roleCookie))
                    .andExpect(status().isOk())
                    .andReturn().getResponse().getContentAsString();
            assertThat(notifs).contains("Ticket báo dẫn mới: " + visitCode);
        }

        // First Saler claims ticket
        mvc.perform(post("/api/v1/visits/" + visitId + "/claim").cookie(salerCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("claimed"));

        // Second claim attempt fails cleanly with 409 Conflict (already_claimed)
        mvc.perform(post("/api/v1/visits/" + visitId + "/claim").cookie(adminCookie))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("already_claimed"));

        // 4. Saler submits deposit (no customer signature) -> Admin approves -> Room becomes rented
        String today = LocalDate.now().toString();
        JsonNode depRes = mapper.readTree(mvc.perform(post("/api/v1/finance/deposits").cookie(salerCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "visit_id", visitId,
                                "deal_date", today,
                                "lease_months", 12,
                                "rent_price", 6000000,
                                "deposit_amount", 6000000,
                                "landlord_commission_gross", 6000000,
                                "customer_support_cost", 500000
                        ))))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
        UUID depositId = UUID.fromString(depRes.get("id").asText());

        mvc.perform(post("/api/v1/finance/deposits/" + depositId + "/decide").cookie(adminCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("action", "approve"))))
                .andExpect(status().isOk());

        // Room status synced to 'rented'
        mvc.perform(get("/api/v1/rooms/" + roomId).cookie(adminCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("rented"));

        // 5. Open monthly payroll & verify dynamic level-based preview + immutable lock
        String month = today.substring(0, 7);
        JsonNode periodRes = mapper.readTree(mvc.perform(post("/api/v1/finance/payroll/periods").cookie(adminCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("month", month))))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
        UUID periodId = UUID.fromString(periodRes.get("id").asText());

        JsonNode preview = mapper.readTree(mvc.perform(get("/api/v1/finance/payroll/periods/" + periodId).cookie(adminCookie))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
        // Net revenue = 6,000,000 - 500,000 = 5,500,000.
        // Saler L2 (0-3 deals -> 45%) = 2,475,000. CTV L1 (0-2 deals -> 20%) = 1,100,000.
        boolean foundSaler = false, foundCtv = false;
        for (JsonNode line : preview.get("lines")) {
            if (line.get("user_id").asText().equals(salerCreated.get("id").asText())) {
                foundSaler = true;
                assertThat(line.get("closed_deals").asInt()).isEqualTo(1);
                assertThat(line.get("commission").asLong()).isEqualTo(2475000L);
            }
            if (line.get("user_id").asText().equals(ctvCreated.get("id").asText())) {
                foundCtv = true;
                assertThat(line.get("closed_deals").asInt()).isEqualTo(1);
                assertThat(line.get("commission").asLong()).isEqualTo(1100000L);
            }
        }
        assertThat(foundSaler && foundCtv).isTrue();

        // Lock period writes immutable snapshots
        mvc.perform(post("/api/v1/finance/payroll/periods/" + periodId + "/lock").cookie(adminCookie))
                .andExpect(status().isOk());
        mvc.perform(get("/api/v1/finance/payroll/periods/" + periodId).cookie(adminCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("locked"));
    }

    @Test
    void walkInDeposit_NoDealOutcome_BuildingCrud_PolicyOverlap_And_TelegramWebhookAuth() throws Exception {
        Cookie adminCookie = loginCookie(adminEmail, "AdminPass#2027");

        // Create Building + Room with manual room_code
        JsonNode building = mapper.readTree(mvc.perform(post("/api/v1/buildings").cookie(adminCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "name", "HATI Test Tower",
                                "code", "HT99",
                                "city", "TP.HCM",
                                "district", "Phú Nhuận",
                                "ward", "Phường 2",
                                "street", "10 Phan Xích Long",
                                "real_address", "10B Phan Xích Long, P.2, Phú Nhuận",
                                "owner_name", "Cô Hoa",
                                "owner_phone", "0933445566"
                        ))))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
        UUID buildingId = UUID.fromString(building.get("id").asText());

        JsonNode manualRoom = mapper.readTree(mvc.perform(post("/api/v1/rooms").cookie(adminCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "building_id", buildingId,
                                "room_code", "PXL-999",
                                "room_name", "Duplex Phú Nhuận",
                                "price", 9000000,
                                "design", "duplex"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.room_code").value("PXL-999"))
                .andReturn().getResponse().getContentAsString());
        UUID roomId = UUID.fromString(manualRoom.get("id").asText());

        // Direct walk-in deposit (no prior visit_id) atomically creates Visit + Deposit in 3NF
        JsonNode walkIn = mapper.readTree(mvc.perform(post("/api/v1/finance/deposits").cookie(adminCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "room_id", roomId,
                                "customer_name", "Trần Walk In",
                                "customer_phone", "0977889900",
                                "rent_price", 9000000,
                                "deposit_amount", 9000000,
                                "landlord_commission_gross", 4500000
                        ))))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
        assertThat(walkIn.get("visit_id").asText()).isNotBlank();

        // Overlapping commission policy rules are rejected cleanly
        CommissionLevelEntity salerL1 = levelRepo.findByRoleAndActiveTrueOrderBySortOrderAsc("saler").get(0);
        mvc.perform(post("/api/v1/finance/policies").cookie(adminCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "name", "Invalid Overlap Policy",
                                "effective_from", "2027-01-01",
                                "rules", List.of(
                                        Map.of("level_id", salerL1.getId(), "min_closed_deals", 0, "max_closed_deals", 3, "commission_pct", 35),
                                        Map.of("level_id", salerL1.getId(), "min_closed_deals", 2, "max_closed_deals", 5, "commission_pct", 45)
                                )
                        ))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("overlapping_policy_tier"));

        // Telegram webhook fails closed without matching secret
        mvc.perform(post("/api/v1/telegram/webhook")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void adminCrud_RoleSwitch_Permissions_Levels_And_SoftDelete() throws Exception {
        Cookie adminCookie = loginCookie(adminEmail, "AdminPass#2027");
        JsonNode adminMe = mapper.readTree(mvc.perform(get("/api/v1/auth/me").cookie(adminCookie))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
        UUID adminId = UUID.fromString(adminMe.get("id").asText());

        // Self delete must be rejected
        mvc.perform(delete("/api/v1/users/" + adminId).cookie(adminCookie))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("cannot_delete_self"));

        // Create a custom level, update it, then delete it once unused
        JsonNode lvl = mapper.readTree(mvc.perform(post("/api/v1/levels").cookie(adminCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "role", "saler",
                                "code", "SL-VIP",
                                "name", "Saler VIP",
                                "sort_order", 99
                        ))))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
        UUID lvlId = UUID.fromString(lvl.get("id").asText());

        mvc.perform(patch("/api/v1/levels/" + lvlId).cookie(adminCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("name", "Saler VIP Updated"))))
                .andExpect(status().isOk());

        // Create CTV with custom password & permissions
        JsonNode created = mapper.readTree(mvc.perform(post("/api/v1/users").cookie(adminCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "role", "ctv",
                                "email", "crud.user@hati.local",
                                "full_name", "CRUD Test User",
                                "phone", "0909998877",
                                "password", "CustomPass#2027",
                                "permissions", List.of("rooms.manage", "banners.manage")
                        ))))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
        UUID uid = UUID.fromString(created.get("id").asText());
        assertThat(created.get("temp_password").isNull()).isTrue();

        // Transition CTV -> Saler (assigned to SL-VIP) -> Admin -> Saler
        mvc.perform(patch("/api/v1/users/" + uid).cookie(adminCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "role", "saler",
                                "level_id", lvlId,
                                "permissions", List.of("rooms.approve")
                        ))))
                .andExpect(status().isOk());

        // Deleting level while in use must fail with 409
        mvc.perform(delete("/api/v1/levels/" + lvlId).cookie(adminCookie))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("level_in_use"));

        // Promote to admin (must drop staff_profile safely without trigger violation)
        mvc.perform(patch("/api/v1/users/" + uid).cookie(adminCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("role", "admin"))))
                .andExpect(status().isOk());

        // Now custom level has 0 staff and can be deleted cleanly
        mvc.perform(delete("/api/v1/levels/" + lvlId).cookie(adminCookie))
                .andExpect(status().isOk());

        // Soft-delete created user; login must fail and user disappears from active list
        mvc.perform(delete("/api/v1/users/" + uid).cookie(adminCookie))
                .andExpect(status().isOk());
        mvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("email", "crud.user@hati.local", "password", "CustomPass#2027"))))
                .andExpect(status().isUnauthorized());
        String usersJson = mvc.perform(get("/api/v1/users").cookie(adminCookie))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(usersJson).doesNotContain(uid.toString());
    }

    @Test
    void revenueAnalytics_And_StaffBannersCrud() throws Exception {
        Cookie adminCookie = loginCookie(adminEmail, "AdminPass#2027");

        // Revenue analytics endpoints work for 7d, 1m, 3m
        for (String range : List.of("7d", "1m", "3m")) {
            JsonNode res = mapper.readTree(mvc.perform(get("/api/v1/finance/analytics?range=" + range + "&scope=all").cookie(adminCookie))
                    .andExpect(status().isOk())
                    .andReturn().getResponse().getContentAsString());
            assertThat(res.get("summary").get("range").asText()).isEqualTo(range);
            assertThat(res.get("series").isArray()).isTrue();
            assertThat(res.get("series").size()).isGreaterThan(0);
            assertThat(res.get("pie_by_source").size()).isEqualTo(2);
            assertThat(res.get("pie_by_structure").size()).isEqualTo(2);
        }

        // Staff banner CRUD + image upload/stream
        JsonNode banner = mapper.readTree(mvc.perform(post("/api/v1/banners").cookie(adminCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "title", "Đua top Tháng 12",
                                "badge", "KHUYẾN KHÍCH",
                                "subtitle", "Chốt 5 phòng nhận thưởng nóng",
                                "cta_label", "Xem phòng",
                                "cta_href", "/staff/rooms",
                                "bg_theme", "orange",
                                "sort_order", 1,
                                "is_active", true
                        ))))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
        UUID bid = UUID.fromString(banner.get("id").asText());

        MockMultipartFile img = new MockMultipartFile("file", "banner.png", "image/png", new byte[]{(byte) 0x89, 'P', 'N', 'G', 1, 2, 3, 4});
        mvc.perform(multipart("/api/v1/media/banners/" + bid).file(img).cookie(adminCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ok").value(true));

        mvc.perform(get("/api/v1/media/banners/" + bid).cookie(adminCookie))
                .andExpect(status().isOk())
                .andExpect(content().contentType("image/png"));

        // Non-admin user cannot create banner
        JsonNode saler = mapper.readTree(mvc.perform(post("/api/v1/users").cookie(adminCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "role", "saler",
                                "email", "saler.banner@hati.local",
                                "full_name", "Saler Banner",
                                "password", "SalerBanner#2027"
                        ))))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
        assertThat(saler.get("ok").asBoolean()).isTrue();
        Cookie salerCookie = loginCookie("saler.banner@hati.local", "SalerBanner#2027");

        mvc.perform(get("/api/v1/banners").cookie(salerCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(bid.toString()));
        mvc.perform(post("/api/v1/banners").cookie(salerCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("title", "Hack Banner"))))
                .andExpect(status().isForbidden());

        mvc.perform(delete("/api/v1/banners/" + bid).cookie(adminCookie))
                .andExpect(status().isOk());
    }

    @Test
    void buildingOps_RoomDisplay_DepositSignature_And_NewsDelete() throws Exception {
        Cookie adminCookie = loginCookie(adminEmail, "AdminPass#2027");

        // 1. room_display setting does not collide with appearance theme 'display'
        mvc.perform(put("/api/v1/appearance?key=display").cookie(adminCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("value", Map.of("theme", "tet")))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.value.theme").value("tet"));
        mvc.perform(put("/api/v1/appearance?key=room_display").cookie(adminCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("value", Map.of(
                                "ctv", Map.of("address", "ward", "building", true, "unit", false, "code", true, "description", true, "move_in", true),
                                "customer", Map.of("address", "district", "building", false, "unit", false, "code", true, "description", true, "move_in", true)
                        )))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.rev").isNumber())
                .andExpect(jsonPath("$.value.ctv.address").value("ward"));
        mvc.perform(get("/api/v1/appearance?key=display").cookie(adminCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.value.theme").value("tet"));

        // 2. Building set_code, search-rooms, move, unlink, duplicates, suggestions
        JsonNode b = mapper.readTree(mvc.perform(post("/api/v1/buildings").cookie(adminCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "name", "Tòa nhà Test Ops",
                                "city", "TP.HCM",
                                "district", "Quận 3",
                                "ward", "Phường 1",
                                "street", "Lê Văn Sỹ",
                                "real_address", "100 Lê Văn Sỹ"
                        ))))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
        UUID bid = UUID.fromString(b.get("id").asText());

        mvc.perform(patch("/api/v1/buildings/" + bid + "/code").cookie(adminCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("code", "OPS1"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value("OPS1"));

        JsonNode room = mapper.readTree(mvc.perform(post("/api/v1/rooms").cookie(adminCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "room_name", "Phòng Test Signature",
                                "price", 8000000,
                                "design", "studio",
                                "city", "TP.HCM",
                                "district", "Quận 3",
                                "ward", "Phường 1",
                                "street", "Lê Văn Sỹ",
                                "real_address", "102 Lê Văn Sỹ",
                                "owner_phone", "0908887766",
                                "owner_note", "Ghi chú chủ nhà test"
                        ))))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
        UUID rid = UUID.fromString(room.get("id").asText());

        mvc.perform(get("/api/v1/rooms/" + rid).cookie(adminCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.private_details.owner_note").value("Ghi chú chủ nhà test"));

        mvc.perform(get("/api/v1/buildings/search-rooms?q=Signature").cookie(adminCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.rooms[0].id").value(rid.toString()));

        mvc.perform(post("/api/v1/buildings/" + bid + "/rooms/move").cookie(adminCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "force", false,
                                "rooms", List.of(Map.of("id", rid.toString(), "floor", "2", "unit", "P201"))
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.results[0].state").value("linked"));

        mvc.perform(get("/api/v1/buildings/duplicates").cookie(adminCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.unit").isArray());
        mvc.perform(get("/api/v1/buildings/suggestions").cookie(adminCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.groups").isArray());

        mvc.perform(post("/api/v1/buildings/" + bid + "/rooms/" + rid + "/unlink").cookie(adminCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.state").value("unlinked"));

        // 3. Deposit with customer PNG signature
        String sig = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
        JsonNode dep = mapper.readTree(mvc.perform(post("/api/v1/finance/deposits").cookie(adminCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "room_id", rid,
                                "customer_name", "Khách Ký Tên",
                                "customer_phone", "0966554433",
                                "rent_price", 8000000,
                                "deposit_amount", 8000000,
                                "landlord_commission_gross", 4000000,
                                "customer_signature", sig
                        ))))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
        UUID depId = UUID.fromString(dep.get("id").asText());

        mvc.perform(get("/api/v1/finance/deposits/" + depId).cookie(adminCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.customer_signature").value(sig))
                .andExpect(jsonPath("$.customer_signed_at").isNotEmpty());

        // 4. News create + delete
        JsonNode post = mapper.readTree(mvc.perform(post("/api/v1/news").cookie(adminCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "title", "Bản tin thử nghiệm",
                                "body", "Nội dung",
                                "kind", "news",
                                "layout", "text",
                                "areas", List.of("home"),
                                "roles", List.of("admin", "saler", "ctv"),
                                "enabled", true
                        ))))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
        UUID postId = UUID.fromString(post.get("id").asText());

        mvc.perform(delete("/api/v1/news/" + postId).cookie(adminCookie))
                .andExpect(status().isOk());
    }

    @Test
    void ctvRoomSubmit_TriggersAdminRealtimeNotification_And_ReviewNotifiesCtv() throws Exception {
        Cookie adminCookie = loginCookie(adminEmail, "AdminPass#2027");

        // SSE stream endpoint opens cleanly for Admin
        mvc.perform(get("/api/v1/notifications/stream").cookie(adminCookie))
                .andExpect(status().isOk());

        // Create an active CTV
        JsonNode ctv = mapper.readTree(mvc.perform(post("/api/v1/users").cookie(adminCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "role", "ctv",
                                "email", "ctv.poster@hati.local",
                                "full_name", "CTV Đăng Phòng",
                                "password", "CtvPoster#2027"
                        ))))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
        assertThat(ctv.get("ok").asBoolean()).isTrue();
        Cookie ctvCookie = loginCookie("ctv.poster@hati.local", "CtvPoster#2027");

        // CTV submits a new room (pending Admin review)
        JsonNode room = mapper.readTree(mvc.perform(post("/api/v1/rooms").cookie(ctvCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "room_name", "Studio CTV Đăng Mới",
                                "price", 6500000,
                                "design", "studio",
                                "city", "TP.HCM",
                                "district", "Bình Thạnh",
                                "ward", "Phường 25",
                                "street", "D2",
                                "real_address", "55 D2",
                                "owner_phone", "0911223344"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.approval_status").value("pending"))
                .andReturn().getResponse().getContentAsString());
        UUID rid = UUID.fromString(room.get("id").asText());
        String code = room.get("room_code").asText();

        // CTV can upload media for their own pending room
        MockMultipartFile photo = new MockMultipartFile("file", "room.png", "image/png", new byte[]{(byte) 0x89, 'P', 'N', 'G', 1, 2, 3, 4});
        mvc.perform(multipart("/api/v1/media/rooms/" + rid + "?type=image&cover=true").file(photo).cookie(ctvCookie))
                .andExpect(status().isOk());

        // CTV sees pending submission under ?mine=true, but default /rooms stays strictly approved+available
        String mineJson = mvc.perform(get("/api/v1/rooms?mine=true").cookie(ctvCookie))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(mineJson).contains(rid.toString());

        String defaultCatalogJson = mvc.perform(get("/api/v1/rooms").cookie(ctvCookie))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(defaultCatalogJson).doesNotContain(rid.toString());

        // Admin receives persisted notification about the new pending room
        String adminNotifs = mvc.perform(get("/api/v1/notifications").cookie(adminCookie))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(adminNotifs).contains("Phòng mới chờ duyệt: " + code);

        // Admin approves the room -> CTV receives notification and room enters default catalog
        mvc.perform(post("/api/v1/rooms/" + rid + "/review").cookie(adminCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("decision", "approved"))))
                .andExpect(status().isOk());

        String ctvNotifs = mvc.perform(get("/api/v1/notifications").cookie(ctvCookie))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(ctvNotifs).contains("Phòng đã được duyệt: " + code);

        String approvedCatalogJson = mvc.perform(get("/api/v1/rooms").cookie(ctvCookie))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(approvedCatalogJson).contains(rid.toString());
    }

    @Test
    void telegramJoinVerification_And_HeartReactionClaimConflictSync() throws Exception {
        Cookie adminCookie = loginCookie(adminEmail, "AdminPass#2027");

        // Create two Salers and one CTV
        JsonNode saler1Res = mapper.readTree(mvc.perform(post("/api/v1/users").cookie(adminCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "role", "saler",
                                "email", "saler1.tg@hati.local",
                                "full_name", "Saler Telegram 1",
                                "password", "SalerOne#2027"
                        ))))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
        UUID saler1Id = UUID.fromString(saler1Res.get("id").asText());
        Cookie saler1Cookie = loginCookie("saler1.tg@hati.local", "SalerOne#2027");

        mvc.perform(post("/api/v1/users").cookie(adminCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "role", "saler",
                                "email", "saler2.tg@hati.local",
                                "full_name", "Saler Telegram 2",
                                "password", "SalerTwo#2027"
                        ))))
                .andExpect(status().isOk());
        Cookie saler2Cookie = loginCookie("saler2.tg@hati.local", "SalerTwo#2027");

        mvc.perform(post("/api/v1/users").cookie(adminCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "role", "ctv",
                                "email", "ctv.tg@hati.local",
                                "full_name", "CTV Telegram",
                                "password", "CtvTgPass#2027"
                        ))))
                .andExpect(status().isOk());
        Cookie ctvCookie = loginCookie("ctv.tg@hati.local", "CtvTgPass#2027");

        // CTV cannot request internal Telegram group join link
        mvc.perform(post("/api/v1/telegram/join-link").cookie(ctvCookie))
                .andExpect(status().isForbidden());

        // Prepare group chat + pending 1-time invite link for Saler 1
        String chatId = "-1009876543210";
        BotChatEntity chat = new BotChatEntity();
        chat.setChatId(chatId);
        chat.setTitle("HATI Saler Test Group");
        chat.setChatType("supergroup");
        chat.setBotStatus("administrator");
        botChatRepo.save(chat);

        String inviteUrl = "https://t.me/+HatiTestJoin123";
        TelegramInviteLinkEntity link = new TelegramInviteLinkEntity();
        link.setUserId(saler1Id);
        link.setChatId(chatId);
        link.setInviteLink(inviteUrl);
        link.setState("pending");
        link.setExpiresAt(OffsetDateTime.now().plusMinutes(10));
        inviteRepo.save(link);

        // Simulate chat_join_request from Telegram -> links telegram_user_id automatically
        String joinUpdateJson = mapper.writeValueAsString(Map.of(
                "update_id", 101,
                "chat_join_request", Map.of(
                        "chat", Map.of("id", Long.parseLong(chatId), "title", "HATI Saler Test Group", "type", "supergroup"),
                        "from", Map.of("id", 777001L, "is_bot", false, "first_name", "Saler", "username", "saler1_tg"),
                        "invite_link", Map.of("invite_link", inviteUrl)
                )
        ));
        telegramInboundService.processUpdate(mapper.readTree(joinUpdateJson));

        JsonNode saler1Me = mapper.readTree(mvc.perform(get("/api/v1/auth/me").cookie(saler1Cookie))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
        assertThat(saler1Me.get("telegramLinked").asBoolean()).isTrue();
        assertThat(saler1Me.get("telegramUsername").asText()).isEqualTo("saler1_tg");
        assertThat(inviteRepo.findByInviteLink(inviteUrl).orElseThrow().getState()).isEqualTo("used");

        // Admin creates an approved room -> CTV submits visit ticket
        JsonNode room = mapper.readTree(mvc.perform(post("/api/v1/rooms").cookie(adminCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "room_name", "Phòng Test Telegram ❤️",
                                "price", 5500000,
                                "design", "studio",
                                "city", "TP.HCM",
                                "district", "Quận 1",
                                "ward", "Bến Nghé",
                                "street", "Lê Lợi",
                                "real_address", "10 Lê Lợi",
                                "owner_phone", "0909123123"
                        ))))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
        UUID roomId = UUID.fromString(room.get("id").asText());

        JsonNode visit = mapper.readTree(mvc.perform(post("/api/v1/visits").cookie(ctvCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "room_id", roomId,
                                "customer_name", "Khách Test Tim",
                                "customer_phone", "0933445566",
                                "scheduled_at", OffsetDateTime.now().plusHours(3).toString()
                        ))))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
        UUID visitId = UUID.fromString(visit.get("id").asText());

        // Notifications for Saler 2 expose visit_id & pending_claim before claiming
        String saler2NotifsBefore = mvc.perform(get("/api/v1/notifications").cookie(saler2Cookie))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(saler2NotifsBefore).contains(visitId.toString());
        assertThat(saler2NotifsBefore).contains("\"visit_status\":\"pending_claim\"");

        // Simulate sent outbox message id on Telegram
        TelegramOutboxEntity ticketOutbox = outboxRepo.findTopByVisitIdAndKindOrderByIdDesc(visitId, "visit_ticket").orElseThrow();
        ticketOutbox.setChatId(chatId);
        ticketOutbox.setMessageId("8899");
        ticketOutbox.setState("sent");
        outboxRepo.save(ticketOutbox);

        // Unlinked Telegram user reacting ❤️ is ignored
        String unlinkedReaction = mapper.writeValueAsString(Map.of(
                "update_id", 102,
                "message_reaction", Map.of(
                        "chat", Map.of("id", Long.parseLong(chatId), "type", "supergroup"),
                        "message_id", 8899,
                        "user", Map.of("id", 999888L, "first_name", "Stranger"),
                        "old_reaction", List.of(),
                        "new_reaction", List.of(Map.of("type", "emoji", "emoji", "❤️"))
                )
        ));
        telegramInboundService.processUpdate(mapper.readTree(unlinkedReaction));
        assertThat(visitRepo.findById(visitId).orElseThrow().getStatus()).isEqualTo("pending_claim");

        // Saler 1 reacts ❤️ on Telegram -> claims ticket atomically
        String saler1Heart = mapper.writeValueAsString(Map.of(
                "update_id", 103,
                "message_reaction", Map.of(
                        "chat", Map.of("id", Long.parseLong(chatId), "type", "supergroup"),
                        "message_id", 8899,
                        "user", Map.of("id", 777001L, "first_name", "Saler 1"),
                        "old_reaction", List.of(),
                        "new_reaction", List.of(Map.of("type", "emoji", "emoji", "❤"))
                )
        ));
        telegramInboundService.processUpdate(mapper.readTree(saler1Heart));

        VisitEntity claimed = visitRepo.findById(visitId).orElseThrow();
        assertThat(claimed.getStatus()).isEqualTo("claimed");
        assertThat(claimed.getSalerId()).isEqualTo(saler1Id);
        // No duplicate visit_update message queued when original visit_ticket was already sent (edited in-place instead)
        assertThat(outboxRepo.findByVisitIdIn(List.of(visitId))).hasSize(1);
        String mergedSample = com.hatiliving.backend.service.TelegramOutboxWorker.mergeClaimedNotice(
                ticketOutbox.getNotice(),
                "✅ ĐÃ NHẬN BỞI: Saler Telegram 1 (SL-001) · Xác nhận qua Website"
        );
        assertThat(mergedSample).doesNotContain("👉");
        assertThat(mergedSample).contains("✅ ĐÃ NHẬN BỞI: Saler Telegram 1 (SL-001) · Xác nhận qua Website");

        // Web conflict check: Saler 2 clicking claim on web notification fails cleanly with 409 already_claimed
        mvc.perform(post("/api/v1/visits/" + visitId + "/claim").cookie(saler2Cookie))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("already_claimed"));

        // Saler 2 notification feed now shows claimed status & Saler 1 name
        String saler2NotifsAfter = mvc.perform(get("/api/v1/notifications").cookie(saler2Cookie))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(saler2NotifsAfter).contains("\"visit_status\":\"claimed\"");
        assertThat(saler2NotifsAfter).contains("Saler Telegram 1");

        // Admin can customize Telegram message templates; CTV is forbidden
        mvc.perform(get("/api/v1/telegram/templates").cookie(ctvCookie))
                .andExpect(status().isForbidden());
        mvc.perform(put("/api/v1/telegram/templates").cookie(adminCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "visit_ticket", "[CUSTOM {{visit_code}}] {{room}} | Khach: {{customer_name}}"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.templates.visit_ticket").value("[CUSTOM {{visit_code}}] {{room}} | Khach: {{customer_name}}"));

        JsonNode customVisit = mapper.readTree(mvc.perform(post("/api/v1/visits").cookie(ctvCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "room_id", roomId,
                                "customer_name", "Khách Custom Template",
                                "customer_phone", "0911222333",
                                "scheduled_at", OffsetDateTime.now().plusHours(5).toString()
                        ))))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
        UUID customVisitId = UUID.fromString(customVisit.get("id").asText());
        String customVisitCode = customVisit.get("visit_code").asText();
        TelegramOutboxEntity customOutbox = outboxRepo.findTopByVisitIdAndKindOrderByIdDesc(customVisitId, "visit_ticket").orElseThrow();
        assertThat(customOutbox.getNotice()).startsWith("[CUSTOM " + customVisitCode + "] ");
        assertThat(customOutbox.getNotice()).contains("Khách Custom Template");

        // Restore default templates so shared test DB stays clean
        mvc.perform(put("/api/v1/telegram/templates").cookie(adminCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isOk());
    }

    @Test
    void visitPublicBeforeAccept_RealAfterAccept_CancelRequiresReason_And_AdminRenewOrDelete() throws Exception {
        Cookie adminCookie = loginCookie(adminEmail, "AdminPass#2027");
        List<CommissionLevelEntity> salerLevels = levelRepo.findByRoleAndActiveTrueOrderBySortOrderAsc("saler");
        List<CommissionLevelEntity> ctvLevels = levelRepo.findByRoleAndActiveTrueOrderBySortOrderAsc("ctv");

        JsonNode saler1 = mapper.readTree(mvc.perform(post("/api/v1/users").cookie(adminCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "role", "saler",
                                "email", "saler.visit1@hati.local",
                                "full_name", "Saler Visit One",
                                "phone", "0905111222",
                                "level_id", salerLevels.get(0).getId()
                        ))))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
        JsonNode saler2 = mapper.readTree(mvc.perform(post("/api/v1/users").cookie(adminCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "role", "saler",
                                "email", "saler.visit2@hati.local",
                                "full_name", "Saler Visit Two",
                                "phone", "0905222333",
                                "level_id", salerLevels.get(0).getId()
                        ))))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
        JsonNode ctv = mapper.readTree(mvc.perform(post("/api/v1/users").cookie(adminCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "role", "ctv",
                                "email", "ctv.visit@hati.local",
                                "full_name", "CTV Visit",
                                "phone", "0905333444",
                                "level_id", ctvLevels.get(0).getId()
                        ))))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());

        Cookie saler1Cookie = loginCookie("saler.visit1@hati.local", saler1.get("temp_password").asText());
        mvc.perform(post("/api/v1/auth/change-password").cookie(saler1Cookie)
                .contentType(MediaType.APPLICATION_JSON)
                .content(mapper.writeValueAsString(Map.of("currentPassword", saler1.get("temp_password").asText(), "newPassword", "SalerVisit1#2027"))))
                .andExpect(status().isOk());

        Cookie saler2Cookie = loginCookie("saler.visit2@hati.local", saler2.get("temp_password").asText());
        mvc.perform(post("/api/v1/auth/change-password").cookie(saler2Cookie)
                .contentType(MediaType.APPLICATION_JSON)
                .content(mapper.writeValueAsString(Map.of("currentPassword", saler2.get("temp_password").asText(), "newPassword", "SalerVisit2#2027"))))
                .andExpect(status().isOk());

        Cookie ctvCookie = loginCookie("ctv.visit@hati.local", ctv.get("temp_password").asText());
        mvc.perform(post("/api/v1/auth/change-password").cookie(ctvCookie)
                .contentType(MediaType.APPLICATION_JSON)
                .content(mapper.writeValueAsString(Map.of("currentPassword", ctv.get("temp_password").asText(), "newPassword", "CtvVisit#2027"))))
                .andExpect(status().isOk());

        JsonNode room = mapper.readTree(mvc.perform(post("/api/v1/rooms").cookie(adminCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "room_name", "Studio Test Bảo Mật Địa Chỉ",
                                "price", 5000000,
                                "design", "studio",
                                "city", "TP.HCM",
                                "district", "Bình Thạnh",
                                "ward", "Phường 1",
                                "street", "Nguyễn Văn Đậu",
                                "real_address", "93/99 Hẻm Bí Mật Nguyễn Văn Đậu",
                                "private_note", "Mã cửa 1234#"
                        ))))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
        UUID roomId = UUID.fromString(room.get("id").asText());

        // 1. CTV submits visit -> notification only shows public address (NOT real_address)
        JsonNode visit = mapper.readTree(mvc.perform(post("/api/v1/visits").cookie(ctvCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "room_id", roomId,
                                "customer_name", "Chị Lan",
                                "customer_phone", "0912345678",
                                "scheduled_at", OffsetDateTime.now().plusHours(4).toString(),
                                "note", "Xem buổi chiều"
                        ))))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
        UUID visitId = UUID.fromString(visit.get("id").asText());

        String s1Before = mvc.perform(get("/api/v1/notifications").cookie(saler1Cookie))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(s1Before).contains("Nguyễn Văn Đậu");
        assertThat(s1Before).doesNotContain("93/99 Hẻm Bí Mật");
        assertThat(s1Before).doesNotContain("\"visit_details\"");

        // 2. Saler 1 accepts -> claim response and Saler 1's notifications unlock real_address; Saler 2 still sees no visit_details
        JsonNode claimRes = mapper.readTree(mvc.perform(post("/api/v1/visits/" + visitId + "/claim").cookie(saler1Cookie))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
        assertThat(claimRes.get("visit_details").get("real_address").asText()).isEqualTo("93/99 Hẻm Bí Mật Nguyễn Văn Đậu");
        assertThat(claimRes.get("visit_details").get("customer_phone").asText()).isEqualTo("0912345678");

        String s1After = mvc.perform(get("/api/v1/notifications").cookie(saler1Cookie))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(s1After).contains("93/99 Hẻm Bí Mật Nguyễn Văn Đậu");
        assertThat(s1After).contains("\"visit_claimed_by_me\":true");

        String s2After = mvc.perform(get("/api/v1/notifications").cookie(saler2Cookie))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(s2After).contains("\"visit_claimed_by\":\"Saler Visit One\"");
        assertThat(s2After).doesNotContain("93/99 Hẻm Bí Mật");

        // 3. Cancelling without reason fails cleanly with missing_reason
        mvc.perform(patch("/api/v1/visits/" + visitId + "/outcome").cookie(saler1Cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("outcome", "cancelled", "note", "   "))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("missing_reason"));

        // Cancelling with reason succeeds and records reason
        mvc.perform(patch("/api/v1/visits/" + visitId + "/outcome").cookie(saler1Cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("outcome", "cancelled", "note", "Khách dời sang tuần sau"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("cancelled"));

        // 4. Admin renews cancelled visit -> returns to pending_claim + broadcasts renewed notification
        mvc.perform(post("/api/v1/visits/" + visitId + "/renew").cookie(adminCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("pending_claim"));

        String s2Renewed = mvc.perform(get("/api/v1/notifications").cookie(saler2Cookie))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(s2Renewed).contains("Làm mới lịch báo dẫn:");

        // Cancel again so Admin can delete it cleanly
        mvc.perform(patch("/api/v1/visits/" + visitId + "/outcome").cookie(adminCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("outcome", "cancelled", "note", "Xóa lịch test"))))
                .andExpect(status().isOk());

        mvc.perform(delete("/api/v1/visits/" + visitId).cookie(adminCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.deleted").value(true));
        assertThat(visitRepo.findById(visitId)).isEmpty();

        // 5. Admin-created visit also starts as pending_claim (NOT auto-claimed by Admin)
        JsonNode adminVisit = mapper.readTree(mvc.perform(post("/api/v1/visits").cookie(adminCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "room_id", roomId,
                                "customer_name", "Anh Tuấn",
                                "customer_phone", "0988111222",
                                "scheduled_at", OffsetDateTime.now().plusHours(6).toString()
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("pending_claim"))
                .andReturn().getResponse().getContentAsString());
        UUID adminVisitId = UUID.fromString(adminVisit.get("id").asText());
        assertThat(visitRepo.findById(adminVisitId).orElseThrow().getSalerId()).isNull();

        // 6. Saler claims adminVisit -> visited_no_deal requires reason; deposit with only visit_id + deposit_amount auto-fills rent_price
        mvc.perform(post("/api/v1/visits/" + adminVisitId + "/claim").cookie(saler1Cookie))
                .andExpect(status().isOk());

        String visitsList = mvc.perform(get("/api/v1/visits").cookie(saler1Cookie))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(visitsList).contains("\"room_price\":5000000");

        mvc.perform(patch("/api/v1/visits/" + adminVisitId + "/outcome").cookie(saler1Cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("outcome", "visited_no_deal", "note", ""))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("missing_reason"));

        JsonNode depOnlyAmt = mapper.readTree(mvc.perform(post("/api/v1/finance/deposits").cookie(saler1Cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "visit_id", adminVisitId,
                                "deposit_amount", 2000000
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("submitted"))
                .andReturn().getResponse().getContentAsString());
        UUID depOnlyId = UUID.fromString(depOnlyAmt.get("id").asText());

        mvc.perform(get("/api/v1/finance/deposits/" + depOnlyId).cookie(saler1Cookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.rent").value(5000000))
                .andExpect(jsonPath("$.deposit").value(2000000));
    }
}

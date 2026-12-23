package com.hatiliving.backend;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.hatiliving.backend.entity.CommissionLevelEntity;
import com.hatiliving.backend.entity.UserEntity;
import com.hatiliving.backend.repository.*;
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
        assertThat(visitRes.get("status").asText()).isEqualTo("pending_claim");
        assertThat(outboxRepo.findTopByVisitIdOrderByIdDesc(visitId)).isPresent();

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
}

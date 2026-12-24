package com.hatiliving.backend.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.hatiliving.backend.config.ApiException;
import com.hatiliving.backend.entity.TelegramSettingEntity;
import com.hatiliving.backend.repository.TelegramSettingRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;
import java.util.concurrent.atomic.AtomicReference;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
public class TelegramTemplateService {
    private static final Pattern TOKEN_PATTERN = Pattern.compile("\\{\\{\\s*([a-zA-Z0-9_]+)\\s*}}");

    public record TemplateField(
            String key,
            String label,
            String description,
            String defaultValue,
            List<String> placeholders
    ) {}

    public static final List<TemplateField> DEFINITIONS = List.of(
            new TemplateField(
                    "visit_ticket",
                    "1. Tin nhắn ticket báo dẫn mới",
                    "Gửi vào nhóm Telegram ngay khi có CTV/Saler/Admin tạo ticket báo dẫn phòng.",
                    String.join("\n",
                            "🔔 HATI · TICKET BÁO DẪN MỚI ({{visit_code}})",
                            "🏠 Phòng: {{room}}",
                            "📍 Khu vực: {{area}}",
                            "⏰ Giờ xem: {{scheduled_at}}",
                            "👤 Khách: {{customer_name}} · {{customer_phone}}",
                            "🤝 {{actor_role}}: {{actor_name}} ({{actor_code}})",
                            "📝 Ghi chú: {{note}}",
                            "{{action_hint}}"
                    ),
                    List.of("visit_code", "room", "area", "scheduled_at", "customer_name", "customer_phone", "actor_role", "actor_name", "actor_code", "note", "action_hint")
            ),
            new TemplateField(
                    "visit_update",
                    "2. Tin nhắn dự phòng khi tin ticket gốc chưa gửi được",
                    "Chỉ gửi riêng tin này nếu tin nhắn ticket gốc chưa tồn tại hoặc gửi lỗi trước đó.",
                    "✅ Ticket {{visit_code}} đã được {{saler_name}} ({{saler_code}}) xác nhận nhận dẫn {{channel_label}}.",
                    List.of("visit_code", "saler_name", "saler_code", "channel_label")
            ),
            new TemplateField(
                    "visit_claimed_append",
                    "3. Dòng trạng thái đã nhận trên tin nhắn ticket gốc",
                    "Tự động thay thế dòng chờ nhận trên tin nhắn ticket gốc trong nhóm Telegram (không gửi thêm tin thứ 2).",
                    "✅ ĐÃ NHẬN BỞI: {{saler_name}} ({{saler_code}}) · Xác nhận {{channel_label}}",
                    List.of("visit_code", "saler_name", "saler_code", "channel_label")
            ),
            new TemplateField(
                    "visit_conflict",
                    "4. Tin nhắn nhắc khi thả ❤️ chậm (conflict)",
                    "Bot trả lời khi có người thả ❤️ vào ticket đã được Saler khác nhận trước đó.",
                    "⚠️ {{message}}",
                    List.of("visit_code", "message")
            ),
            new TemplateField(
                    "deposit_notice",
                    "5. Tin nhắn báo đặt cọc mới",
                    "Gửi vào nhóm Telegram khi Saler/Admin khai báo đặt cọc chốt phòng.",
                    "💰 Khai báo đặt cọc mới {{deposit_code}} (Lịch {{visit_code}})",
                    List.of("deposit_code", "visit_code", "room", "customer_name", "saler_name", "deposit_amount", "rent_price")
            )
    );

    private static final Map<String, TemplateField> BY_KEY;
    static {
        Map<String, TemplateField> map = new LinkedHashMap<>();
        for (TemplateField def : DEFINITIONS) map.put(def.key(), def);
        BY_KEY = Collections.unmodifiableMap(map);
    }

    private final TelegramSettingRepository settingRepo;
    private final ObjectMapper mapper;
    private final AtomicReference<Map<String, String>> cachedOverrides = new AtomicReference<>();

    public TelegramTemplateService(TelegramSettingRepository settingRepo, ObjectMapper mapper) {
        this.settingRepo = settingRepo;
        this.mapper = mapper;
    }

    public Map<String, Object> getConfigPayload() {
        Map<String, String> active = resolveAll();
        Map<String, String> defaults = new LinkedHashMap<>();
        List<Map<String, Object>> fields = new ArrayList<>();
        for (TemplateField def : DEFINITIONS) {
            defaults.put(def.key(), def.defaultValue());
            Map<String, Object> f = new LinkedHashMap<>();
            f.put("key", def.key());
            f.put("label", def.label());
            f.put("description", def.description());
            f.put("default_value", def.defaultValue());
            f.put("placeholders", def.placeholders());
            fields.add(f);
        }
        return Map.of(
                "templates", active,
                "defaults", defaults,
                "fields", fields
        );
    }

    @Transactional
    public Map<String, Object> saveTemplates(UUID adminId, Map<String, String> incoming) {
        Map<String, String> clean = new LinkedHashMap<>();
        if (incoming != null) {
            for (TemplateField def : DEFINITIONS) {
                if (!incoming.containsKey(def.key())) continue;
                String raw = incoming.get(def.key());
                String trimmed = raw == null ? "" : raw.trim();
                if (trimmed.length() > 2000) {
                    throw ApiException.badRequest("template_too_long", "Mẫu tin nhắn tối đa 2000 ký tự (" + def.label() + ").");
                }
                if (!trimmed.isEmpty() && !trimmed.equals(def.defaultValue())) {
                    clean.put(def.key(), trimmed);
                }
            }
        }

        TelegramSettingEntity setting = settingRepo.findById(TelegramOutboxWorker.SETTING_KEY)
                .orElseGet(TelegramSettingEntity::new);
        try {
            setting.setTemplatesJson(clean.isEmpty() ? null : mapper.writeValueAsString(clean));
        } catch (Exception e) {
            throw ApiException.badRequest("invalid_templates", "Không lưu được mẫu tin nhắn Telegram.");
        }
        setting.setUpdatedBy(adminId);
        settingRepo.save(setting);
        cachedOverrides.set(Collections.unmodifiableMap(clean));
        return getConfigPayload();
    }

    public String render(String key, Map<String, String> vars) {
        TemplateField def = BY_KEY.get(key);
        if (def == null) throw new IllegalArgumentException("Unknown template key: " + key);
        String template = resolveAll().getOrDefault(key, def.defaultValue());

        String[] rawLines = template.replace("\r\n", "\n").split("\n", -1);
        List<String> renderedLines = new ArrayList<>(rawLines.length);
        for (String line : rawLines) {
            boolean hadToken = false;
            boolean hadNonBlankToken = false;
            Matcher m = TOKEN_PATTERN.matcher(line);
            StringBuilder sb = new StringBuilder();
            while (m.find()) {
                hadToken = true;
                String tokenName = m.group(1);
                String val = vars != null ? vars.getOrDefault(tokenName, "") : "";
                if (val == null) val = "";
                if (!val.isBlank()) hadNonBlankToken = true;
                m.appendReplacement(sb, Matcher.quoteReplacement(val));
            }
            m.appendTail(sb);
            String outLine = sb.toString().trim();
            if (hadToken && !hadNonBlankToken) {
                // Skip optional lines whose placeholders all resolved to blank (e.g. missing note or area)
                continue;
            }
            if (!outLine.isEmpty()) {
                renderedLines.add(outLine);
            }
        }
        if (renderedLines.isEmpty()) {
            return def.defaultValue();
        }
        return String.join("\n", renderedLines);
    }

    public void invalidateCache() {
        cachedOverrides.set(null);
    }

    private Map<String, String> resolveAll() {
        Map<String, String> overrides = cachedOverrides.get();
        if (overrides == null) {
            overrides = loadOverridesFromDb();
            cachedOverrides.set(overrides);
        }
        Map<String, String> merged = new LinkedHashMap<>();
        for (TemplateField def : DEFINITIONS) {
            String custom = overrides.get(def.key());
            merged.put(def.key(), (custom != null && !custom.isBlank()) ? custom : def.defaultValue());
        }
        return merged;
    }

    private Map<String, String> loadOverridesFromDb() {
        String raw = settingRepo.findById(TelegramOutboxWorker.SETTING_KEY)
                .map(TelegramSettingEntity::getTemplatesJson)
                .orElse(null);
        if (raw == null || raw.isBlank()) return Map.of();
        try {
            Map<String, String> parsed = mapper.readValue(raw, new TypeReference<>() {});
            return parsed != null ? Collections.unmodifiableMap(parsed) : Map.of();
        } catch (Exception e) {
            return Map.of();
        }
    }
}

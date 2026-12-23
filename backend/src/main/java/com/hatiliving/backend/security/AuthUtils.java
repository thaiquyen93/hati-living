package com.hatiliving.backend.security;

import com.hatiliving.backend.config.ApiException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.Set;

public final class AuthUtils {
    private AuthUtils() {}

    public static HatiPrincipal current() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof HatiPrincipal principal) {
            return principal;
        }
        throw ApiException.unauthorized("auth_required", "Phiên đăng nhập đã hết. Hãy đăng nhập lại.");
    }

    public static HatiPrincipal requireRoles(String... allowedRoles) {
        HatiPrincipal p = current();
        if (!Set.of(allowedRoles).contains(p.role())) {
            throw ApiException.forbidden("forbidden", "Bạn không có quyền thực hiện thao tác này.");
        }
        return p;
    }
}

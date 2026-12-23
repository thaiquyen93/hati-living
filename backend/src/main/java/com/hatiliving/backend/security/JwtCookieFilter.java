package com.hatiliving.backend.security;

import com.hatiliving.backend.config.AppProperties;
import com.hatiliving.backend.entity.UserEntity;
import com.hatiliving.backend.repository.AccountLockRepository;
import com.hatiliving.backend.repository.UserRepository;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@Component
public class JwtCookieFilter extends OncePerRequestFilter {
    private static final Set<String> ALLOWED_WHEN_MUST_CHANGE = Set.of(
            "/api/v1/auth/me",
            "/api/v1/auth/change-password",
            "/api/v1/auth/logout"
    );

    private final JwtService jwtService;
    private final AppProperties props;
    private final UserRepository userRepo;
    private final AccountLockRepository lockRepo;
    private final AuthPrincipalCache authCache;

    public JwtCookieFilter(JwtService jwtService, AppProperties props, UserRepository userRepo,
                           AccountLockRepository lockRepo, AuthPrincipalCache authCache) {
        this.jwtService = jwtService;
        this.props = props;
        this.userRepo = userRepo;
        this.lockRepo = lockRepo;
        this.authCache = authCache;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
            throws ServletException, IOException {
        String token = extractToken(req);
        if (token != null) {
            try {
                UUID userId = jwtService.verifyAndGetUserId(token);
                HatiPrincipal principal = authCache.getPrincipal(userId);
                if (principal == null) {
                    UserEntity user = userRepo.findById(userId).orElse(null);
                    if (user != null && user.isActive() && user.getDeletedAt() == null && !lockRepo.existsById(userId)) {
                        principal = new HatiPrincipal(
                                user.getId(),
                                user.getEmail(),
                                user.getUserCode(),
                                user.getFullName(),
                                user.getRole(),
                                user.isMustChangePassword()
                        );
                        authCache.putPrincipal(userId, principal);
                    }
                }
                if (principal != null) {
                    if (principal.mustChangePassword() && !ALLOWED_WHEN_MUST_CHANGE.contains(req.getRequestURI())) {
                        res.setStatus(HttpServletResponse.SC_FORBIDDEN);
                        res.setContentType("application/json;charset=UTF-8");
                        res.getWriter().write("{\"error\":\"must_change_password\",\"code\":\"must_change_password\",\"message\":\"Cần đổi mật khẩu tạm trước khi tiếp tục.\"}");
                        return;
                    }
                    var auth = new UsernamePasswordAuthenticationToken(
                            principal,
                            null,
                            List.of(new SimpleGrantedAuthority("ROLE_" + principal.role().toUpperCase()))
                    );
                    SecurityContextHolder.getContext().setAuthentication(auth);
                }
            } catch (Exception ignored) {
                SecurityContextHolder.clearContext();
            }
        }
        chain.doFilter(req, res);
    }

    private String extractToken(HttpServletRequest req) {
        String header = req.getHeader("Authorization");
        if (header != null && header.regionMatches(true, 0, "Bearer ", 0, 7)) {
            String t = header.substring(7).trim();
            if (!t.isEmpty()) return t;
        }
        Cookie[] cookies = req.getCookies();
        if (cookies != null) {
            String cookieName = props.getJwt().getCookieName();
            for (Cookie c : cookies) {
                if (cookieName.equals(c.getName()) && c.getValue() != null && !c.getValue().isBlank()) {
                    return c.getValue().trim();
                }
            }
        }
        return null;
    }
}

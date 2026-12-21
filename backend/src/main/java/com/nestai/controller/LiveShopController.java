package com.nestai.controller;

import java.util.Arrays;
import java.util.List;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.nestai.ecommerce.LiveShopService;
import com.nestai.exception.ApiException;

/** Live listings from stores' official partner APIs (Amazon Creators API, Flipkart Affiliate API). */
@RestController
@RequestMapping("/api/v1/ecommerce/live")
public class LiveShopController {

    private final LiveShopService service;

    public LiveShopController(LiveShopService service) {
        this.service = service;
    }

    @GetMapping("/platforms")
    public List<LiveShopService.PlatformStatus> platforms() {
        return service.platforms();
    }

    @GetMapping("/search")
    public LiveShopService.SearchResponse search(@RequestParam(defaultValue = "") String q, @RequestParam(defaultValue = "") String platforms) {
        if (q.isBlank()) throw ApiException.badRequest("Enter something to search for.");
        if (q.length() > 120) throw ApiException.badRequest("Search text must be 120 characters or fewer.");
        List<String> ids = Arrays.stream(platforms.split(",")).map(String::trim).filter(s -> !s.isEmpty()).toList();
        return service.search(q, ids);
    }
}

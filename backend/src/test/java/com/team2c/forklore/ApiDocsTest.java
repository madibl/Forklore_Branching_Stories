package com.team2c.forklore;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;

/** Checks that the generated OpenAPI document lists the API's endpoints. */
@SpringBootTest
@AutoConfigureMockMvc
class ApiDocsTest {

    @Autowired
    private MockMvc mockMvc;

    /** {@code /v3/api-docs} describes the login endpoint. */
    @Test
    void apiDocsListEndpoints() throws Exception {
        mockMvc.perform(get("/v3/api-docs"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.paths['/api/auth/login']").exists());
    }

    /** The documented endpoints use the HTTP methods the frontend calls. */
    @Test
    void apiDocsListHttpMethods() throws Exception {
        mockMvc.perform(get("/v3/api-docs"))
                .andExpect(jsonPath("$.paths['/api/auth/login'].post").exists())
                .andExpect(jsonPath("$.paths['/api/users'].get").exists());
    }
    
    /** {@code GET /api/tags} appears in the generated documentation. */
    @Test
    void apiDocsListTagsEndpoint() throws Exception {
        mockMvc.perform(get("/v3/api-docs"))
                .andExpect(jsonPath("$.paths['/api/tags'].get").exists());
    }

    /** No schema in the documentation mentions a password hash. */
    @Test
    void apiDocsNeverMentionPasswordHash() throws Exception {
        mockMvc.perform(get("/v3/api-docs"))
                .andExpect(jsonPath("$..passwordHash").doesNotExist());
    }
    
}

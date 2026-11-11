package com.team2c.forklore.tag;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.team2c.forklore.TestJwt;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

/** Tests {@code GET /api/tags} through the full stack on in-memory H2. */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class TagControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private TagRepository tags;

    /** Tags come back with id and name, sorted by name. */
    @Test
    void returnsTagsSortedByName() throws Exception {
        tags.saveAll(List.of(new Tag("mystery"), new Tag("fantasy"), new Tag("horror")));

        mockMvc.perform(get("/api/tags").with(TestJwt.asUser(1L)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(3))
                .andExpect(jsonPath("$[0].name").value("fantasy"))
                .andExpect(jsonPath("$[1].name").value("horror"))
                .andExpect(jsonPath("$[2].name").value("mystery"))
                .andExpect(jsonPath("$[0].id").isNumber());
    }

    /** With no tags saved, the list is empty. */
    @Test
    void returnsEmptyListWhenNoTags() throws Exception {
        mockMvc.perform(get("/api/tags").with(TestJwt.asUser(1L)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
    }

    /** A request without a login is rejected. */
    @Test
    void rejectsAnonymousRequest() throws Exception {
        mockMvc.perform(get("/api/tags"))
                .andExpect(status().isUnauthorized());
    }
}

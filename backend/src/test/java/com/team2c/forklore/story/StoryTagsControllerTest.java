package com.team2c.forklore.story;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.team2c.forklore.TestJwt;
import com.team2c.forklore.collaborator.Collaborator;
import com.team2c.forklore.collaborator.CollaboratorRepository;
import com.team2c.forklore.collaborator.CollaboratorRole;
import com.team2c.forklore.tag.Tag;
import com.team2c.forklore.tag.TagRepository;
import com.team2c.forklore.user.User;
import com.team2c.forklore.user.UserRepository;
import jakarta.persistence.EntityManager;
import java.util.Set;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

/** Tests {@code PUT /api/users/{userId}/stories/{storyId}/tags} and the tags in story responses. */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class StoryTagsControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository users;

    @Autowired
    private StoryRepository stories;

    @Autowired
    private TagRepository tags;

    @Autowired
    private CollaboratorRepository collaborators;

    @Autowired
    private EntityManager entityManager;

    private User owner;
    private User editor;
    private User viewer;
    private User stranger;
    private Story story;

    /** The owner has a story; one user edits it, one views it and one is unrelated. */
    @BeforeEach
    void seed() {
        owner = users.save(new User("owner", "owner@example.com", "hash"));
        editor = users.save(new User("editor", "editor@example.com", "hash"));
        viewer = users.save(new User("viewer", "viewer@example.com", "hash"));
        stranger = users.save(new User("stranger", "stranger@example.com", "hash"));
        Tag fantasy = tags.save(new Tag("fantasy"));
        tags.save(new Tag("horror"));
        tags.save(new Tag("mystery"));
        story = new Story(owner.getId(), "Tagged story", "desc", StoryVisibility.PUBLIC);
        story.setTags(Set.of(fantasy));
        story = stories.save(story);
        collaborators.save(new Collaborator(story.getId(), editor.getId(),
                CollaboratorRole.EDITOR));
        collaborators.save(new Collaborator(story.getId(), viewer.getId(),
                CollaboratorRole.VIEWER));
        stories.flush();
    }

    private ResultActions putTags(User actor, Object storyId, String json) throws Exception {
        return mockMvc.perform(put("/api/users/{u}/stories/{s}/tags", actor.getId(), storyId)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json)
                .with(TestJwt.asUser(actor.getId())));
    }

    /** The owner's request replaces the whole tag set and the response shows the new tags. */
    @Test
    void ownerReplacesTagSet() throws Exception {
        putTags(owner, story.getId(), "{\"tags\":[\"horror\",\"mystery\"]}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tags.length()").value(2))
                .andExpect(jsonPath("$.tags[0]").value("horror"))
                .andExpect(jsonPath("$.tags[1]").value("mystery"))
                .andExpect(jsonPath("$.role").value("owner"));

        entityManager.flush();
        entityManager.clear();
        assertEquals(2, stories.findById(story.getId()).orElseThrow().getTags().size());
    }

    /** An editor may change tags, and an empty list removes them all. */
    @Test
    void editorCanChangeAndClearTags() throws Exception {
        putTags(editor, story.getId(), "{\"tags\":[]}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tags.length()").value(0))
                .andExpect(jsonPath("$.role").value("editor"));
    }

    /** Viewers and strangers get 403 and nothing changes. */
    @Test
    void viewerAndStrangerAreForbidden() throws Exception {
        putTags(viewer, story.getId(), "{\"tags\":[\"horror\"]}")
                .andExpect(status().isForbidden());
        putTags(stranger, story.getId(), "{\"tags\":[\"horror\"]}")
                .andExpect(status().isForbidden());

        entityManager.clear();
        assertEquals(Set.of("fantasy"), Set.copyOf(
                stories.findById(story.getId()).orElseThrow().getTagNames()));
    }

    /** A stranger who names an unknown tag still gets 403, not 400. */
    @Test
    void strangerIsForbiddenBeforeTagsAreChecked() throws Exception {
        putTags(stranger, story.getId(), "{\"tags\":[\"nope\"]}")
                .andExpect(status().isForbidden());
    }

    /** An unknown tag is a 400 and the existing tags are kept. */
    @Test
    void unknownTagIsBadRequest() throws Exception {
        putTags(owner, story.getId(), "{\"tags\":[\"horror\",\"nope\"]}")
                .andExpect(status().isBadRequest());

        entityManager.clear();
        assertEquals(1, stories.findById(story.getId()).orElseThrow().getTags().size());
    }

    /** A request without a tags list is a 400. */
    @Test
    void missingTagsListIsBadRequest() throws Exception {
        putTags(owner, story.getId(), "{}").andExpect(status().isBadRequest());
    }

    /** A missing story is a 404. */
    @Test
    void missingStoryIsNotFound() throws Exception {
        putTags(owner, 999999L, "{\"tags\":[\"horror\"]}").andExpect(status().isNotFound());
    }

    /** The route user must be the caller. */
    @Test
    void routeUserMustMatchCaller() throws Exception {
        mockMvc.perform(put("/api/users/{u}/stories/{s}/tags", owner.getId(), story.getId())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"tags\":[]}")
                        .with(TestJwt.asUser(stranger.getId())))
                .andExpect(status().isForbidden());
    }

    /** The user's story list includes each story's tags. */
    @Test
    void storyListIncludesTags() throws Exception {
        mockMvc.perform(get("/api/users/{id}/stories", owner.getId())
                        .with(TestJwt.asUser(owner.getId())))
                .andExpect(jsonPath("$[0].tags[0]").value("fantasy"));
    }

    /** The story details include the story's tags. */
    @Test
    void storyDetailsIncludeTags() throws Exception {
        mockMvc.perform(get("/api/stories/{id}", story.getId())
                        .with(TestJwt.asUser(stranger.getId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tags[0]").value("fantasy"));
    }
}

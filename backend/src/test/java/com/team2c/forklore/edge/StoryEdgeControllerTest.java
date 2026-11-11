package com.team2c.forklore.edge;

import com.team2c.forklore.TestJwt;
import com.team2c.forklore.collaborator.Collaborator;
import com.team2c.forklore.collaborator.CollaboratorRepository;
import com.team2c.forklore.collaborator.CollaboratorRole;
import static org.hamcrest.Matchers.nullValue;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.team2c.forklore.node.StoryNode;
import com.team2c.forklore.node.StoryNodeRepository;
import com.team2c.forklore.story.Story;
import com.team2c.forklore.story.StoryRepository;
import com.team2c.forklore.user.User;
import com.team2c.forklore.user.UserRepository;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;

/**
 * Tests the story edge endpoints through the full stack on in-memory H2.
 * Each test's data is rolled back.
 */
@SpringBootTest
@Transactional
class StoryEdgeControllerTest {

    private static final long MISSING_ID = 999_999L;

    @Autowired
    private WebApplicationContext applicationContext;

    private MockMvc mockMvc;

    @Autowired
    private StoryEdgeRepository edges;

    @Autowired
    private StoryNodeRepository storyNodes;

    @Autowired
    private StoryRepository stories;

    @Autowired
    private UserRepository users;

    @Autowired
    private CollaboratorRepository collaborators;

    private User owner;
    private User editor;
    private User viewer;
    private User stranger;
    private Story story;
    private Story otherStory;
    private StoryNode opening;
    private StoryNode tower;
    private StoryNode cellar;

    @BeforeEach
    void seed() {
        owner = users.save(new User("alice", "alice@example.com", "hash"));
        editor = users.save(new User("editor", "editor@example.com", "hash"));
        viewer = users.save(new User("viewer", "viewer@example.com", "hash"));
        stranger = users.save(new User("stranger", "stranger@example.com", "hash"));
        story = stories.save(new Story(owner.getId(), "Lighthouse", null));
        otherStory = stories.save(new Story(owner.getId(), "Other story", null));
        opening = storyNodes.saveAndFlush(
                new StoryNode(story.getId(), owner.getId(), "Arrival", "You arrive."));
        tower = storyNodes.saveAndFlush(
                new StoryNode(story.getId(), owner.getId(), "Tower", "Stairs creak."));
        cellar = storyNodes.saveAndFlush(
                new StoryNode(story.getId(), owner.getId(), "Cellar", "It is dark."));
        story.setStartNodeId(opening.getId());
        story = stories.saveAndFlush(story);
        mockMvc = MockMvcBuilders.webAppContextSetup(applicationContext)
                .apply(springSecurity())
                .defaultRequest(get("/").with(TestJwt.asUser(owner.getId())))
                .build();
    }

    /** Listing edges returns every connection in the story. */
    @Test
    void listsEdges() throws Exception {
        edges.save(new StoryEdge(story.getId(), opening.getId(), tower.getId(), "Climb", 0));

        mockMvc.perform(get(edgesUrl(story.getId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].label").value("Climb"));
    }

    /** Listing edges for a missing story returns 404. */
    @Test
    void listReturns404ForMissingStory() throws Exception {
        mockMvc.perform(get(edgesUrl(MISSING_ID)))
                .andExpect(status().isNotFound());
    }

    @Test
    void strangerCannotReadPrivateEdges() throws Exception {
        mockMvc.perform(get(edgesUrl(story.getId())).with(TestJwt.asUser(stranger.getId())))
                .andExpect(status().isForbidden());
    }

    @Test
    void viewerCanReadPrivateEdgesButCannotCreateOne() throws Exception {
        collaborators.save(new Collaborator(story.getId(), viewer.getId(), CollaboratorRole.VIEWER));
        long edgesBefore = edges.count();

        mockMvc.perform(get(edgesUrl(story.getId())).with(TestJwt.asUser(viewer.getId())))
                .andExpect(status().isOk());
        mockMvc.perform(post(edgesUrl(story.getId()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(createJson(opening.getId(), tower.getId(), "Climb"))
                        .with(TestJwt.asUser(viewer.getId())))
                .andExpect(status().isForbidden());

        assertEquals(edgesBefore, edges.count());
    }

    @Test
    void editorCanCreateEdges() throws Exception {
        collaborators.save(new Collaborator(story.getId(), editor.getId(), CollaboratorRole.EDITOR));

        mockMvc.perform(post(edgesUrl(story.getId()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(createJson(opening.getId(), tower.getId(), "Climb"))
                        .with(TestJwt.asUser(editor.getId())))
                .andExpect(status().isCreated());
    }

    /** Linking two existing nodes creates an edge with the next display order. */
    @Test
    void createsEdge() throws Exception {
        mockMvc.perform(post(edgesUrl(story.getId()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(createJson(opening.getId(), tower.getId(), "Climb the stairs")))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.fromNodeId").value(opening.getId()))
                .andExpect(jsonPath("$.toNodeId").value(tower.getId()))
                .andExpect(jsonPath("$.label").value("Climb the stairs"))
                .andExpect(jsonPath("$.displayOrder").value(0));

        mockMvc.perform(post(edgesUrl(story.getId()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(createJson(opening.getId(), cellar.getId(), "Check the cellar")))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.displayOrder").value(1));
    }

    /** An edge cannot connect a node to itself. */
    @Test
    void createRejectsSelfLoop() throws Exception {
        mockMvc.perform(post(edgesUrl(story.getId()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(createJson(opening.getId(), opening.getId(), "Loop")))
                .andExpect(status().isBadRequest());
    }

    /** An edge cannot use a node from another story. */
    @Test
    void createRejectsUnknownNode() throws Exception {
        mockMvc.perform(post(edgesUrl(story.getId()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(createJson(opening.getId(), MISSING_ID, "Go")))
                .andExpect(status().isBadRequest());
    }

    /** An edge can be removed when the destination still has another way in. */
    @Test
    void deletesEdgeWhenDestinationKeepsAnotherParent() throws Exception {
        StoryEdge climb = edges.saveAndFlush(
                new StoryEdge(story.getId(), opening.getId(), tower.getId(), "Climb", 0));
        edges.saveAndFlush(new StoryEdge(story.getId(), cellar.getId(), tower.getId(), "Back up", 0));

        mockMvc.perform(deleteEdge(story.getId(), climb.getId()))
                .andExpect(status().isNoContent());

        assertEquals(1, edges.findByStoryId(story.getId()).size());
        assertEquals(3, storyNodes.findByStoryId(story.getId()).size());
    }

    /** Deleting the only edge into a node would leave that node unreachable. */
    @Test
    void deleteRejectsOnlyIncomingEdge() throws Exception {
        StoryEdge edge = edges.saveAndFlush(
                new StoryEdge(story.getId(), opening.getId(), tower.getId(), "Climb", 0));

        mockMvc.perform(deleteEdge(story.getId(), edge.getId()))
                .andExpect(status().isBadRequest());

        assertEquals(1, edges.findByStoryId(story.getId()).size());
    }

    /** Deleting an edge that does not exist returns 404. */
    @Test
    void deleteReturns404ForMissingEdge() throws Exception {
        mockMvc.perform(deleteEdge(story.getId(), MISSING_ID))
                .andExpect(status().isNotFound());
    }

    /** An edge cannot be deleted through another story's URL. */
    @Test
    void deleteReturns404ForWrongStory() throws Exception {
        StoryEdge edge = edges.saveAndFlush(
                new StoryEdge(story.getId(), opening.getId(), tower.getId(), "Climb", 0));

        mockMvc.perform(deleteEdge(otherStory.getId(), edge.getId()))
                .andExpect(status().isNotFound());

        assertEquals(1, edges.findByStoryId(story.getId()).size());
    }

    /** Editing an edge changes its text and nothing else. */
    @Test
    void updatesLabel() throws Exception {
        StoryEdge edge = edges.saveAndFlush(
                new StoryEdge(story.getId(), opening.getId(), tower.getId(), "Climb", 3));

        mockMvc.perform(put(edgeUrl(story.getId(), edge.getId()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(updateJson("Climb the stairs")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(edge.getId()))
                .andExpect(jsonPath("$.label").value("Climb the stairs"))
                .andExpect(jsonPath("$.fromNodeId").value(opening.getId()))
                .andExpect(jsonPath("$.toNodeId").value(tower.getId()))
                .andExpect(jsonPath("$.displayOrder").value(3));

        assertEquals("Climb the stairs", edges.findById(edge.getId()).orElseThrow().getLabel());
    }

    /** Surrounding spaces are not kept. */
    @Test
    void updateTrimsLabel() throws Exception {
        StoryEdge edge = edges.saveAndFlush(
                new StoryEdge(story.getId(), opening.getId(), tower.getId(), "Climb", 0));

        mockMvc.perform(put(edgeUrl(story.getId(), edge.getId()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(updateJson("  Go up  ")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.label").value("Go up"));
    }

    /** A blank or missing label clears the text. */
    @Test
    void updateClearsBlankLabel() throws Exception {
        StoryEdge edge = edges.saveAndFlush(
                new StoryEdge(story.getId(), opening.getId(), tower.getId(), "Climb", 0));

        mockMvc.perform(put(edgeUrl(story.getId(), edge.getId()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(updateJson("   ")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.label").value(nullValue()));
        assertNull(edges.findById(edge.getId()).orElseThrow().getLabel());

        mockMvc.perform(put(edgeUrl(story.getId(), edge.getId()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"label\":null}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.label").value(nullValue()));
    }

    /** Text of exactly the largest length is accepted, one character more is rejected. */
    @Test
    void updateEnforcesLabelLength() throws Exception {
        StoryEdge edge = edges.saveAndFlush(
                new StoryEdge(story.getId(), opening.getId(), tower.getId(), "Climb", 0));

        mockMvc.perform(put(edgeUrl(story.getId(), edge.getId()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(updateJson("a".repeat(StoryEdgeController.MAX_LABEL_LENGTH))))
                .andExpect(status().isOk());
        mockMvc.perform(put(edgeUrl(story.getId(), edge.getId()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(updateJson("a".repeat(StoryEdgeController.MAX_LABEL_LENGTH + 1))))
                .andExpect(status().isBadRequest());

        assertEquals(StoryEdgeController.MAX_LABEL_LENGTH,
                edges.findById(edge.getId()).orElseThrow().getLabel().length());
    }

    /** Editing an edge that does not exist returns 404. */
    @Test
    void updateReturns404ForMissingEdge() throws Exception {
        mockMvc.perform(put(edgeUrl(story.getId(), MISSING_ID))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(updateJson("Climb")))
                .andExpect(status().isNotFound());
    }

    /** Editing an edge in a story that does not exist returns 404. */
    @Test
    void updateReturns404ForMissingStory() throws Exception {
        mockMvc.perform(put(edgeUrl(MISSING_ID, 1))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(updateJson("Climb")))
                .andExpect(status().isNotFound());
    }

    /** An edge cannot be edited through another story's URL. */
    @Test
    void updateReturns404ForWrongStory() throws Exception {
        StoryEdge edge = edges.saveAndFlush(
                new StoryEdge(story.getId(), opening.getId(), tower.getId(), "Climb", 0));

        mockMvc.perform(put(edgeUrl(otherStory.getId(), edge.getId()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(updateJson("Hijacked")))
                .andExpect(status().isNotFound());

        assertEquals("Climb", edges.findById(edge.getId()).orElseThrow().getLabel());
    }

    /** A viewer, a commenter and a stranger cannot create, relabel or delete choices. */
    @Test
    void nonEditorsCannotChangeChoices() throws Exception {
        // The tower has two ways in, so deleting one would succeed if the actor were allowed.
        StoryEdge climb = edges.saveAndFlush(
                new StoryEdge(story.getId(), opening.getId(), tower.getId(), "Climb", 0));
        edges.saveAndFlush(new StoryEdge(story.getId(), cellar.getId(), tower.getId(), "Back up", 0));
        User vera = member("vera", CollaboratorRole.VIEWER);
        User carl = member("carl", CollaboratorRole.COMMENTER);
        User sam = users.save(new User("sam", "sam@example.com", "hash"));

        for (User user : List.of(vera, carl, sam)) {
            createEdgeAs(user, opening.getId(), cellar.getId(), "Sneak")
                    .andExpect(status().isForbidden());
            updateEdgeAs(user, climb.getId(), "Hijacked")
                    .andExpect(status().isForbidden());
            mockMvc.perform(deleteEdgeAs(user, story.getId(), climb.getId()))
                    .andExpect(status().isForbidden());
        }

        assertEquals(2, edges.findByStoryId(story.getId()).size());
        assertEquals("Climb", edges.findById(climb.getId()).orElseThrow().getLabel());
    }

    /** An editor can create, relabel and delete choices. */
    @Test
    void editorCanChangeChoices() throws Exception {
        User eddie = member("eddie", CollaboratorRole.EDITOR);
        StoryEdge climb = edges.saveAndFlush(
                new StoryEdge(story.getId(), opening.getId(), tower.getId(), "Climb", 0));
        edges.saveAndFlush(new StoryEdge(story.getId(), cellar.getId(), tower.getId(), "Back up", 0));
    
        createEdgeAs(eddie, opening.getId(), cellar.getId(), "Check the cellar")
                .andExpect(status().isCreated());
        updateEdgeAs(eddie, climb.getId(), "Climb the stairs")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.label").value("Climb the stairs"));
        mockMvc.perform(deleteEdgeAs(eddie, story.getId(), climb.getId()))
                .andExpect(status().isNoContent());
    }

    /** A request with no authentication is rejected and changes nothing. */
    @Test
    void unauthenticatedChangesAreRejected() throws Exception {
        MockMvc anonymous = MockMvcBuilders.webAppContextSetup(applicationContext)
                .apply(springSecurity())
                .build();
        StoryEdge climb = edges.saveAndFlush(
                new StoryEdge(story.getId(), opening.getId(), tower.getId(), "Climb", 0));
        edges.saveAndFlush(new StoryEdge(story.getId(), cellar.getId(), tower.getId(), "Back up", 0));

        anonymous.perform(post(edgesUrl(story.getId()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(createJson(opening.getId(), cellar.getId(), "Go")))
                .andExpect(status().isUnauthorized());
        anonymous.perform(put(edgeUrl(story.getId(), climb.getId()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(updateJson("Hijacked")))
                .andExpect(status().isUnauthorized());
        anonymous.perform(delete(edgeUrl(story.getId(), climb.getId())))
                .andExpect(status().isUnauthorized());

        assertEquals(2, edges.findByStoryId(story.getId()).size());
        assertEquals("Climb", edges.findById(climb.getId()).orElseThrow().getLabel());
    }

    // Helper methods
    private String edgesUrl(long storyId) {
        return "/api/stories/%d/edges".formatted(storyId);
    }

    private String edgeUrl(long storyId, long edgeId) {
        return "/api/stories/%d/edges/%d".formatted(storyId, edgeId);
    }

    private String createJson(long fromNodeId, long toNodeId, String label) {
        return "{\"fromNodeId\":%d,\"toNodeId\":%d,\"label\":\"%s\"}"
                .formatted(fromNodeId, toNodeId, label);
    }

    private String updateJson(String label) {
        return "{\"label\":\"%s\"}".formatted(label);
    }

    private ResultActions createEdgeAs(User actor, long fromNodeId, long toNodeId, String label)
            throws Exception {
        return mockMvc.perform(post(edgesUrl(story.getId()))
                .contentType(MediaType.APPLICATION_JSON)
                .content(createJson(fromNodeId, toNodeId, label))
                .with(TestJwt.asUser(actor.getId())));
    }

    private ResultActions updateEdgeAs(User actor, long edgeId, String label) throws Exception {
        return mockMvc.perform(put(edgeUrl(story.getId(), edgeId))
                .contentType(MediaType.APPLICATION_JSON)
                .content(updateJson(label))
                .with(TestJwt.asUser(actor.getId())));
    }

    private MockHttpServletRequestBuilder deleteEdgeAs(User actor, long storyId, long edgeId) {
        return delete(edgeUrl(storyId, edgeId)).with(TestJwt.asUser(actor.getId()));
    }

    private MockHttpServletRequestBuilder deleteEdge(long storyId, long edgeId) {
        return deleteEdgeAs(owner, storyId, edgeId);
    }

    private User member(String username, CollaboratorRole role) {
        User user = users.save(new User(username, username + "@example.com", "hash"));
        collaborators.saveAndFlush(new Collaborator(story.getId(), user.getId(), role));
        return user;
    }
}
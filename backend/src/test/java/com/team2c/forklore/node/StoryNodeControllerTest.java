package com.team2c.forklore.node;

import com.team2c.forklore.TestJwt;
import com.team2c.forklore.collaborator.Collaborator;
import com.team2c.forklore.collaborator.CollaboratorRepository;
import com.team2c.forklore.collaborator.CollaboratorRole;
import static org.hamcrest.Matchers.nullValue;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.team2c.forklore.edge.StoryEdge;
import com.team2c.forklore.edge.StoryEdgeRepository;
import com.team2c.forklore.story.Story;
import com.team2c.forklore.story.StoryRepository;
import com.team2c.forklore.user.User;
import com.team2c.forklore.user.UserRepository;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import org.springframework.transaction.annotation.Transactional;


/**
 * Tests the story node endpoints through the full stack:
 * HTTP request -> controller -> repository -> Hibernate -> database.
 * These are the same requests the React story editor sends.
 *
 * <p>The tests run on the in-memory H2 database configured in
 * {@code src/test/resources/application.properties}.
 */
@SpringBootTest
@AutoConfigureMockMvc
// Each test's data is rolled back, so tests do not affect one another.
@Transactional
class StoryNodeControllerTest {

    /** An id that no story or user is given during these tests. */
    private static final long MISSING_ID = 999_999L;

    @Autowired
    private WebApplicationContext applicationContext;

    private MockMvc mockMvc;

    @Autowired
    private StoryNodeRepository storyNodes;

    @Autowired
    private StoryRepository stories;

    @Autowired
    private StoryEdgeRepository edges;

    @Autowired
    private UserRepository users;

    @Autowired
    private CollaboratorRepository collaborators;

    private User author;
    private User editor;
    private User viewer;
    private User stranger;
    private Story story;
    private Story otherStory;
    private StoryNode existing;

    /**
     * Alice owns two stories. The first holds one start node, "Opening"; the second has no nodes
     * and is used for first-chapter creation and wrong-story checks.
     */
    @BeforeEach
    void seed() {
        author = users.save(new User("alice", "alice@example.com", "hash"));
        editor = users.save(new User("editor", "editor@example.com", "hash"));
        viewer = users.save(new User("viewer", "viewer@example.com", "hash"));
        stranger = users.save(new User("stranger", "stranger@example.com", "hash"));
        story = stories.save(new Story(author.getId(), "Alice story", null));
        otherStory = stories.save(new Story(author.getId(), "Other story", null));
        existing = storyNodes.saveAndFlush(
                new StoryNode(story.getId(), author.getId(), "Opening", "Once upon a time"));
        story.setStartNodeId(existing.getId());
        story = stories.saveAndFlush(story);
        mockMvc = MockMvcBuilders.webAppContextSetup(applicationContext)
                .apply(springSecurity())
                .defaultRequest(get("/").with(TestJwt.asUser(author.getId())))
                .build();
    }

    /** Listing a story's nodes returns the nodes in that story. */
    @Test
    void listsNodesInStory() throws Exception {
        mockMvc.perform(get(nodesUrl(story.getId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].title").value("Opening"));
    }

    /** Listing a story with no nodes returns an empty list, not an error. */
    @Test
    void listsNothingForStoryWithoutNodes() throws Exception {
        mockMvc.perform(get(nodesUrl(otherStory.getId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
    }

    /** Listing the nodes of a story that does not exist returns 404. */
    @Test
    void listReturns404ForMissingStory() throws Exception {
        mockMvc.perform(get(nodesUrl(MISSING_ID)))
                .andExpect(status().isNotFound());
    }

    @Test
    void strangerCannotReadPrivateNodes() throws Exception {
        mockMvc.perform(get(nodesUrl(story.getId())).with(TestJwt.asUser(stranger.getId())))
                .andExpect(status().isForbidden());
        mockMvc.perform(get(nodeUrl(story.getId(), existing.getId()))
                        .with(TestJwt.asUser(stranger.getId())))
                .andExpect(status().isForbidden());
    }

    @Test
    void viewerCanReadPrivateNodesButCannotEdit() throws Exception {
        collaborators.save(new Collaborator(story.getId(), viewer.getId(), CollaboratorRole.VIEWER));

        mockMvc.perform(get(nodesUrl(story.getId())).with(TestJwt.asUser(viewer.getId())))
                .andExpect(status().isOk());
        mockMvc.perform(put(nodeUrl(story.getId(), existing.getId()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(updateJson("Hijacked", "New text"))
                        .with(TestJwt.asUser(viewer.getId())))
                .andExpect(status().isForbidden());

        assertEquals("Opening", storyNodes.findById(existing.getId()).orElseThrow().getTitle());
    }

    @Test
    void editorCanCreateNodesAndIsRecordedAsAuthor() throws Exception {
        collaborators.save(new Collaborator(story.getId(), editor.getId(), CollaboratorRole.EDITOR));

        createNode(story.getId(), editor.getId(),
                        createJson(author.getId(), "Editor branch", "Text", existing.getId(), null))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.node.authorId").value(editor.getId()));
    }

    @Test
    void strangerCanReadPublicNodesButCannotEditThem() throws Exception {
        Story publicStory = stories.save(new Story(author.getId(), "Public", null,
                com.team2c.forklore.story.StoryVisibility.PUBLIC));
        StoryNode publicNode = storyNodes.saveAndFlush(
                new StoryNode(publicStory.getId(), author.getId(), "Public opening", "Text"));
        publicStory.setStartNodeId(publicNode.getId());
        stories.saveAndFlush(publicStory);

        mockMvc.perform(get(nodesUrl(publicStory.getId()))
                        .with(TestJwt.asUser(stranger.getId())))
                .andExpect(status().isOk());
        mockMvc.perform(put(nodeUrl(publicStory.getId(), publicNode.getId()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(updateJson("Hijacked", "New text"))
                        .with(TestJwt.asUser(stranger.getId())))
                .andExpect(status().isForbidden());
    }

    /** Loading an existing node returns its text for the editor. */
    @Test
    void getsNode() throws Exception {
        mockMvc.perform(get(nodeUrl(story.getId(), existing.getId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(existing.getId()))
                .andExpect(jsonPath("$.storyId").value(story.getId()))
                .andExpect(jsonPath("$.title").value("Opening"))
                .andExpect(jsonPath("$.content").value("Once upon a time"));
    }

    /** A node cannot be loaded through a story it does not belong to. */
    @Test
    void getReturns404ForWrongStory() throws Exception {
        mockMvc.perform(get(nodeUrl(otherStory.getId(), existing.getId())))
                .andExpect(status().isNotFound());
    }

    /** Loading a node id that does not exist returns 404. */
    @Test
    void getReturns404ForMissingNode() throws Exception {
        mockMvc.perform(get(nodeUrl(story.getId(), MISSING_ID)))
                .andExpect(status().isNotFound());
    }

    /** The first node in an empty story becomes the start node and has no edge. */
    @Test
    void createsStartNodeOnEmptyStory() throws Exception {
        createNode(otherStory.getId(), author.getId(),
                        createJson(MISSING_ID, "Opening", "Once upon a time", null, null))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.node.title").value("Opening"))
                .andExpect(jsonPath("$.edge").value(nullValue()));

        Story reloaded = stories.findById(otherStory.getId()).orElseThrow();
        assertEquals(storyNodes.findByStoryId(otherStory.getId()).get(0).getId(),
                reloaded.getStartNodeId());
    }

    /** Branching from a node creates the child and an edge in one request. */
    @Test
    void createsBranchWithEdge() throws Exception {
        createNode(story.getId(), author.getId(),
                        createJson(MISSING_ID, "Chapter 2", "The plot thickens",
                                existing.getId(), "Open the door"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.node.id").isNumber())
                .andExpect(jsonPath("$.node.storyId").value(story.getId()))
                .andExpect(jsonPath("$.node.authorId").value(author.getId()))
                .andExpect(jsonPath("$.node.title").value("Chapter 2"))
                .andExpect(jsonPath("$.edge.fromNodeId").value(existing.getId()))
                .andExpect(jsonPath("$.edge.label").value("Open the door"))
                .andExpect(jsonPath("$.edge.displayOrder").value(0));

        assertEquals(2, storyNodes.findByStoryId(story.getId()).size());
        assertEquals(1, edges.findByStoryId(story.getId()).size());
    }

    /** A node may be created before any text is written. */
    @Test
    void createsNodeWithEmptyContent() throws Exception {
        createNode(story.getId(), author.getId(),
                        createJson(author.getId(), "Draft", "", existing.getId(), null))
                .andExpect(status().isCreated());
    }

    /** Later chapters must name the parent they branch from. */
    @Test
    void createRejectsMissingFromNodeWhenStoryHasNodes() throws Exception {
        createNode(story.getId(), author.getId(),
                        createJson(author.getId(), "Orphan", "Text", null, null))
                .andExpect(status().isBadRequest());

        assertEquals(1, storyNodes.findByStoryId(story.getId()).size());
        assertEquals(0, edges.findByStoryId(story.getId()).size());
    }

    /** Branching from a node in another story is rejected. */
    @Test
    void createRejectsUnknownFromNode() throws Exception {
        createNode(story.getId(), author.getId(),
                        createJson(author.getId(), "Chapter 2", "Text", MISSING_ID, "Go"))
                .andExpect(status().isBadRequest());
    }

    /** A blank title is rejected. */
    @Test
    void createRejectsBlankTitle() throws Exception {
        createNode(story.getId(), author.getId(),
                        createJson(author.getId(), "   ", "Some text", existing.getId(), null))
                .andExpect(status().isBadRequest());
    }

    /** The authenticated user authors the node even when no author ID is sent in the body. */
    @Test
    void createUsesAuthenticatedUserWhenBodyOmitsAuthor() throws Exception {
        createNode(story.getId(), author.getId(),
                        "{\"title\":\"Chapter 2\",\"content\":\"Text\",\"fromNodeId\":%d}"
                                .formatted(existing.getId()))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.node.authorId").value(author.getId()));
    }

    /** A body-supplied author ID cannot override the authenticated user. */
    @Test
    void createIgnoresSpoofedBodyAuthor() throws Exception {
        createNode(story.getId(), author.getId(),
                        createJson(MISSING_ID, "Chapter 2", "Text", existing.getId(), null))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.node.authorId").value(author.getId()));
    }

    /** Creating a node in a story that does not exist returns 404 and saves nothing. */
    @Test
    void createReturns404ForMissingStory() throws Exception {
        createNode(MISSING_ID, author.getId(),
                        createJson(author.getId(), "Chapter 2", "Text", null, null))
                .andExpect(status().isNotFound());

        assertEquals(0, storyNodes.findByStoryId(MISSING_ID).size());
    }

    /** Saving from the editor replaces the node's title and content. */
    @Test
    void updatesNode() throws Exception {
        mockMvc.perform(put(nodeUrl(story.getId(), existing.getId()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(updateJson("Opening (revised)", "It was a dark and stormy night")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Opening (revised)"))
                .andExpect(jsonPath("$.content").value("It was a dark and stormy night"));

        StoryNode reloaded = storyNodes.findById(existing.getId()).orElseThrow();
        assertEquals("It was a dark and stormy night", reloaded.getContent());
    }

    /** Saving with a blank title is rejected and leaves the node unchanged. */
    @Test
    void updateRejectsBlankTitle() throws Exception {
        mockMvc.perform(put(nodeUrl(story.getId(), existing.getId()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(updateJson("", "New text")))
                .andExpect(status().isBadRequest());

        assertEquals("Once upon a time",
                storyNodes.findById(existing.getId()).orElseThrow().getContent());
    }

    /** A node cannot be edited through a story it does not belong to. */
    @Test
    void updateReturns404ForWrongStory() throws Exception {
        mockMvc.perform(put(nodeUrl(otherStory.getId(), existing.getId()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(updateJson("Hijacked", "Hijacked")))
                .andExpect(status().isNotFound());
    }

    /** The start node cannot be deleted. */
    @Test
    void deleteRejectsStartNode() throws Exception {
        mockMvc.perform(deleteNode(story.getId(), existing.getId()))
                .andExpect(status().isBadRequest());

        assertTrue(storyNodes.findById(existing.getId()).isPresent());
        assertEquals(existing.getId(), stories.findById(story.getId()).orElseThrow().getStartNodeId());
    }

    /** A leaf that is not the start node is deleted along with the edges that pointed at it. */
    @Test
    void deletesLeafNode() throws Exception {
        StoryNode leaf = storyNodes.saveAndFlush(
                new StoryNode(story.getId(), author.getId(), "Ending", "The end."));
        edges.saveAndFlush(new StoryEdge(story.getId(), existing.getId(), leaf.getId(), "Finish", 0));

        mockMvc.perform(deleteNode(story.getId(), leaf.getId()))
                .andExpect(status().isNoContent());

        assertTrue(storyNodes.findById(leaf.getId()).isEmpty());
        assertEquals(0, edges.findByStoryId(story.getId()).size());
    }

    /** Deleting a leaf removes all its incoming edges, including edges from multiple parents. */
    @Test
    void deletesLeafAndAllIncomingEdges() throws Exception {
        StoryNode secondParent = storyNodes.saveAndFlush(
                new StoryNode(story.getId(), author.getId(), "Branch", "A second route."));
        StoryNode leaf = storyNodes.saveAndFlush(
                new StoryNode(story.getId(), author.getId(), "Ending", "The end."));
        edges.saveAndFlush(
                new StoryEdge(story.getId(), existing.getId(), secondParent.getId(), "Branch", 0));
        edges.saveAndFlush(
                new StoryEdge(story.getId(), existing.getId(), leaf.getId(), "First route", 1));
        edges.saveAndFlush(
                new StoryEdge(story.getId(), secondParent.getId(), leaf.getId(), "Second route", 0));

        mockMvc.perform(deleteNode(story.getId(), leaf.getId()))
                .andExpect(status().isNoContent());

        assertTrue(storyNodes.findById(leaf.getId()).isEmpty());
        assertEquals(1, edges.findByStoryId(story.getId()).size());
        assertEquals(secondParent.getId(), edges.findByStoryId(story.getId()).get(0).getToNodeId());
    }

    /** A node cannot be deleted through another story's URL. */
    @Test
    void deleteReturns404ForWrongStory() throws Exception {
        mockMvc.perform(deleteNode(otherStory.getId(), existing.getId()))
                .andExpect(status().isNotFound());

        assertTrue(storyNodes.findById(existing.getId()).isPresent());
    }

    /** Deleting an unknown node returns 404 without changing the story. */
    @Test
    void deleteReturns404ForMissingNode() throws Exception {
        mockMvc.perform(deleteNode(story.getId(), MISSING_ID))
                .andExpect(status().isNotFound());

        assertEquals(1, storyNodes.findByStoryId(story.getId()).size());
    }

    /** A node that still branches to other chapters cannot be deleted. */
    @Test
    void deleteRejectsNodeWithChildren() throws Exception {
        StoryNode middle = storyNodes.saveAndFlush(
                new StoryNode(story.getId(), author.getId(), "Middle", "A turn."));
        StoryNode leaf = storyNodes.saveAndFlush(
                new StoryNode(story.getId(), author.getId(), "Ending", "The end."));
        edges.saveAndFlush(new StoryEdge(story.getId(), existing.getId(), middle.getId(), "Go", 0));
        edges.saveAndFlush(new StoryEdge(story.getId(), middle.getId(), leaf.getId(), "Finish", 0));

        mockMvc.perform(deleteNode(story.getId(), middle.getId()))
                .andExpect(status().isBadRequest());

        assertEquals(3, storyNodes.findByStoryId(story.getId()).size());
        assertEquals(2, edges.findByStoryId(story.getId()).size());
    }

    /** Editing a node in a story that does not exist returns 404. */
    @Test
    void updateReturns404ForMissingStory() throws Exception {
        mockMvc.perform(put(nodeUrl(MISSING_ID, existing.getId()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(updateJson("Title", "Text")))
                .andExpect(status().isNotFound());
    }

    /** Markdown formatting is stored as plain text and comes back unchanged. */
    @Test
    void updateKeepsMarkdownContentUnchanged() throws Exception {
        String markdown = "# Chapter\\n\\nSome **bold** and *italic* text.\\n\\n- one\\n- two";

        mockMvc.perform(put(nodeUrl(story.getId(), existing.getId()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(updateJson("Opening", markdown)))
                .andExpect(status().isOk());

        assertEquals("# Chapter\n\nSome **bold** and *italic* text.\n\n- one\n- two",
                storyNodes.findById(existing.getId()).orElseThrow().getContent());
    }

    /** Saving without a content field is rejected and leaves the node unchanged. */
    @Test
    void updateRejectsMissingContent() throws Exception {
        mockMvc.perform(put(nodeUrl(story.getId(), existing.getId()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"actorId\":%d,\"title\":\"Opening\"}".formatted(author.getId())))
                .andExpect(status().isBadRequest());

        assertEquals("Once upon a time",
                storyNodes.findById(existing.getId()).orElseThrow().getContent());
    }

    /** Content of exactly the largest size the column holds is accepted. */
    @Test
    void updateAcceptsContentAtSizeLimit() throws Exception {
        String atLimit = "a".repeat(StoryNodeController.MAX_CONTENT_BYTES);

        mockMvc.perform(put(nodeUrl(story.getId(), existing.getId()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(updateJson("Opening", atLimit)))
                .andExpect(status().isOk());
    }

    /** Content one byte over the limit is rejected and leaves the node unchanged. */
    @Test
    void updateRejectsContentOverSizeLimit() throws Exception {
        String overLimit = "a".repeat(StoryNodeController.MAX_CONTENT_BYTES + 1);

        mockMvc.perform(put(nodeUrl(story.getId(), existing.getId()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(updateJson("Opening", overLimit)))
                .andExpect(status().isBadRequest());

        assertEquals("Once upon a time",
                storyNodes.findById(existing.getId()).orElseThrow().getContent());
    }

    /** The limit counts UTF-8 bytes, so text with few characters but many bytes is rejected. */
    @Test
    void updateCountsBytesNotCharacters() throws Exception {
        // 30,000 characters but 60,000 bytes fits; 40,000 characters is 80,000 bytes and does not.
        mockMvc.perform(put(nodeUrl(story.getId(), existing.getId()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(updateJson("Opening", "é".repeat(30_000))))
                .andExpect(status().isOk());
        mockMvc.perform(put(nodeUrl(story.getId(), existing.getId()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(updateJson("Opening", "é".repeat(40_000))))
                .andExpect(status().isBadRequest());
    }

    /** Creating a node with content over the limit is rejected. */
    @Test
    void createRejectsContentOverSizeLimit() throws Exception {
        String overLimit = "a".repeat(StoryNodeController.MAX_CONTENT_BYTES + 1);

        createNode(story.getId(), author.getId(),
                        createJson(author.getId(), "Chapter 2", overLimit, existing.getId(), null))
                .andExpect(status().isBadRequest());
    }

    /** A viewer, a commenter and a stranger cannot edit, create or delete chapters. */
    @Test
    void nonEditorsCannotChangeChapters() throws Exception {
        StoryNode leaf = storyNodes.saveAndFlush(
                new StoryNode(story.getId(), author.getId(), "Ending", "The end."));
        edges.saveAndFlush(new StoryEdge(story.getId(), existing.getId(), leaf.getId(), "Finish", 0));
        User vera = member("vera", CollaboratorRole.VIEWER);
        User carl = member("carl", CollaboratorRole.COMMENTER);
        User sam = users.save(new User("sam", "sam@example.com", "hash"));
    
        for (User user : List.of(vera, carl, sam)) {
            updateNodeAs(user, story.getId(), existing.getId(), "Hijacked", "Hijacked")
                    .andExpect(status().isForbidden());
            createNode(story.getId(), user.getId(),
                    createJson(user.getId(), "Chapter 2", "Text", existing.getId(), "Go"))
                    .andExpect(status().isForbidden());
            mockMvc.perform(deleteNodeAs(user, story.getId(), leaf.getId()))
                    .andExpect(status().isForbidden());
        }

        assertEquals("Once upon a time",
                storyNodes.findById(existing.getId()).orElseThrow().getContent());
        assertEquals(2, storyNodes.findByStoryId(story.getId()).size());
        assertEquals(1, edges.findByStoryId(story.getId()).size());
    }

    /** An editor can edit, create and delete chapters, just like the owner. */
    @Test
    void editorCanChangeChapters() throws Exception {
        User eddie = member("eddie", CollaboratorRole.EDITOR);
    
        updateNodeAs(eddie, story.getId(), existing.getId(), "Opening (edited)", "Edited text")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Opening (edited)"));
    
        createNode(story.getId(), eddie.getId(),
                createJson(eddie.getId(), "Chapter 2", "Text", existing.getId(), "Go"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.node.authorId").value(eddie.getId()));

        StoryNode created = storyNodes.findByStoryId(story.getId()).stream()
                .filter(node -> node.getTitle().equals("Chapter 2")).findFirst().orElseThrow();
        mockMvc.perform(deleteNodeAs(eddie, story.getId(), created.getId()))
                .andExpect(status().isNoContent());
    }


    /** A request with no authentication is rejected and changes nothing. */
    @Test
    void unauthenticatedChangesAreRejected() throws Exception {
        MockMvc anonymous = MockMvcBuilders.webAppContextSetup(applicationContext)
                .apply(springSecurity())
                .build();
        StoryNode leaf = storyNodes.saveAndFlush(
                new StoryNode(story.getId(), author.getId(), "Ending", "The end."));
        edges.saveAndFlush(new StoryEdge(story.getId(), existing.getId(), leaf.getId(), "Finish", 0));
    
        anonymous.perform(put(nodeUrl(story.getId(), existing.getId()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"Opening\",\"content\":\"Changed\"}"))
                .andExpect(status().isUnauthorized());
        anonymous.perform(delete(nodeUrl(story.getId(), leaf.getId())))
                .andExpect(status().isUnauthorized());

        assertEquals("Once upon a time",
                storyNodes.findById(existing.getId()).orElseThrow().getContent());
        assertTrue(storyNodes.findById(leaf.getId()).isPresent());
    }

    
    /** A role in one story gives no rights in another. */
    @Test
    void editorOfOneStoryCannotEditAnother() throws Exception {
        User eddie = member("eddie", CollaboratorRole.EDITOR);
        StoryNode otherNode = storyNodes.saveAndFlush(
                new StoryNode(otherStory.getId(), author.getId(), "Elsewhere", "Text"));
    
        updateNodeAs(eddie, otherStory.getId(), otherNode.getId(), "Hijacked", "Hijacked")
                .andExpect(status().isForbidden());
    }


    // HELPER METHODS //

    private String nodesUrl(long storyId) {
        return "/api/stories/%d/nodes".formatted(storyId);
    }

    private String nodeUrl(long storyId, long nodeId) {
        return "/api/stories/%d/nodes/%d".formatted(storyId, nodeId);
    }

    private ResultActions createNode(long storyId, Long userId, String json) throws Exception {
        return mockMvc.perform(post(nodesUrl(storyId))
                .contentType(MediaType.APPLICATION_JSON)
                .content(json)
                .with(TestJwt.asUser(userId)));
    }

    /** Builds the JSON body that the create endpoint expects. */
    private String createJson(long authorId, String title, String content, Long fromNodeId,
            String label) {
        StringBuilder json = new StringBuilder();
        json.append("{\"authorId\":").append(authorId)
                .append(",\"title\":\"").append(title).append('"')
                .append(",\"content\":\"").append(content).append('"');
        if (fromNodeId != null) {
            json.append(",\"fromNodeId\":").append(fromNodeId);
        }
        if (label != null) {
            json.append(",\"label\":\"").append(label).append('"');
        }
        return json.append('}').toString();
    }

    /** Builds the JSON body for an update, sent by the story's author. */
    private String updateJson(String title, String content) {
        return updateJsonAs(author, title, content);
    }

    /** Builds the JSON body for an update, sent by {@code actor}. */
    private String updateJsonAs(User actor, String title, String content) {
        return "{\"actorId\":%d,\"title\":\"%s\",\"content\":\"%s\"}"
                .formatted(actor.getId(), title, content);
    }

    /** A DELETE of a node, sent by {@code actor}. */
    private MockHttpServletRequestBuilder deleteNodeAs(User actor, long storyId, long nodeId) {
        return delete(nodeUrl(storyId, nodeId))
                .with(TestJwt.asUser(actor.getId()));
    }

    /** A DELETE of a node, sent by the story's author. */
    private MockHttpServletRequestBuilder deleteNode(long storyId, long nodeId) {
        return deleteNodeAs(author, storyId, nodeId);
    }

    /** Saves a user who is a collaborator on {@code story} with the given role. */
    private User member(String username, CollaboratorRole role) {
        User user = users.save(new User(username, username + "@example.com", "hash"));
        collaborators.saveAndFlush(new Collaborator(story.getId(), user.getId(), role));
        return user;
    }

    /** Sends an authenticated PUT request to update a node's title and content as the specified user. */
    private ResultActions updateNodeAs(User actor, long storyId, long nodeId,
        String title, String content) throws Exception {
    return mockMvc.perform(put(nodeUrl(storyId, nodeId))
            .contentType(MediaType.APPLICATION_JSON)
            .content(updateJsonAs(actor, title, content))
            .with(TestJwt.asUser(actor.getId())));
}
}
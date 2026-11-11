package com.team2c.forklore.node;

import com.team2c.forklore.auth.CurrentUser;
import com.team2c.forklore.edge.StoryEdgeController.EdgeResponse;
import java.time.LocalDateTime;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** REST endpoints for reading and editing story nodes, under {@code /api/stories/{storyId}/nodes}. */
@RestController
@RequestMapping("/api/stories/{storyId}/nodes")
public class StoryNodeController {

    /**
     * Largest chapter text, in UTF-8 bytes, that the {@code content} TEXT column can hold. Counted
     * in bytes because accented letters and emoji take more than one byte each.
     */
    static final int MAX_CONTENT_BYTES = StoryNodeService.MAX_CONTENT_BYTES;

    /**
     * JSON body sent by the client when creating a chapter.
     *
     * @param title required chapter title
     * @param content chapter text; an empty string is allowed, null is not
     * @param fromNodeId omitted only for the opening chapter; otherwise the chapter being branched from
     * @param label choice text for the new branch, ignored when {@code fromNodeId} is omitted
     */
    public record CreateNodeRequest(String title, String content, Long fromNodeId,
            String label) {
    }

    /** JSON body sent by the client when the editor saves a node. */
    public record UpdateNodeRequest(String title, String content) {
    }

    /** JSON body returned for a node. */
    public record NodeResponse(Long id, Long storyId, Long authorId, String title, String content,
            LocalDateTime createdAt, LocalDateTime updatedAt) {

        /** Copies a saved chapter into the JSON shape returned to the client. */
        static NodeResponse of(StoryNode node) {
            return new NodeResponse(node.getId(), node.getStoryId(), node.getAuthorId(),
                    node.getTitle(), node.getContent(), node.getCreatedAt(), node.getUpdatedAt());
        }
    }

    /**
     * JSON body returned after creating a node. {@code edge} is null when this was the story's
     * first chapter.
     */
    public record CreateNodeResponse(NodeResponse node, EdgeResponse edge) {
    }

    private final StoryNodeService storyNodeService;
    private final CurrentUser currentUser;

    /**
     * Creates the controller. Spring supplies all arguments automatically.
     *
     * @param storyNodeService the service used to manage story nodes
     */
    public StoryNodeController(StoryNodeService storyNodeService, CurrentUser currentUser) {
        this.storyNodeService = storyNodeService;
        this.currentUser = currentUser;
    }

    /**
     * Lists every node in a story.
     *
     * @param storyId the story's id
     * @param jwt the logged-in user, if any
     * @return 200 with the story's nodes, possibly empty, or 404 if the story does not exist
     * @throws ResponseStatusException with 403 if the user cannot read a private story
     */
    @GetMapping
    public ResponseEntity<List<NodeResponse>> getStoryNodes(@PathVariable Long storyId,
            @AuthenticationPrincipal Jwt jwt) {
        return storyNodeService.listForStory(storyId, currentUser.requireId(jwt))
                .map(nodes -> ResponseEntity.ok(nodes.stream().map(NodeResponse::of).toList()))
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    /**
     * Loads one node so the editor can display it.
     *
     * @param storyId the story the node must belong to
     * @param nodeId the node's id
     * @param jwt the logged-in user, if any
     * @return 200 with the node, or 404 if the story does not exist or the node is not in it
     * @throws ResponseStatusException with 403 if the user cannot read a private story
     */
    @GetMapping("/{nodeId}")
    public ResponseEntity<NodeResponse> getStoryNode(@PathVariable Long storyId,
            @PathVariable Long nodeId, @AuthenticationPrincipal Jwt jwt) {
        return storyNodeService.findByIdAndStoryId(storyId, nodeId, currentUser.requireId(jwt))
                .map(node -> ResponseEntity.ok(NodeResponse.of(node)))
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    /**
     * Creates a new node in a story.
     *
     * <p>With no {@code fromNodeId}, the node becomes the story's start chapter (only allowed when
     * the story has none yet). With a {@code fromNodeId}, the node is created and an edge is
     * added from that parent, which is what the graph "branch" button uses.
     *
     * @param storyId the story to add the node to
     * @param request the title, content, optional parent node and choice label
     * @param jwt the logged-in user
     * @return 201 with the node and optional edge, 400 if the request is invalid (including content
     *     over {@value #MAX_CONTENT_BYTES} bytes), 403 if the user cannot edit the story, or 404
     *     if the story does not exist
     */
    @PostMapping
    public ResponseEntity<CreateNodeResponse> createStoryNode(@PathVariable Long storyId,
            @RequestBody CreateNodeRequest request, @AuthenticationPrincipal Jwt jwt) {
        StoryNodeService.CreateResult result = storyNodeService.create(storyId,
                currentUser.requireId(jwt),
                request.title(), request.content(), request.fromNodeId(), request.label());
        return switch (result.status()) {
            case SUCCESS -> ResponseEntity.status(HttpStatus.CREATED)
                    .body(new CreateNodeResponse(NodeResponse.of(result.node()),
                            result.edge() == null ? null : EdgeResponse.of(result.edge())));
            case INVALID -> ResponseEntity.badRequest().build();
            case NOT_FOUND -> ResponseEntity.notFound().build();
        };
    }

    /**
     * Saves the editor's changes to a node's title and content.
     *
     * @param storyId the story the node must belong to
     * @param nodeId the node's id
     * @param request the new title and content
     * @param jwt the logged-in user
     * @return 200 with the updated node, 400 if a field is missing, the title is blank, or the content
     *     is over {@value #MAX_CONTENT_BYTES} bytes, 403 if the user cannot edit the story, or
     *     404 if the story does not exist or the node is not in it
     */
    @PutMapping("/{nodeId}")
    public ResponseEntity<NodeResponse> updateStoryNode(@PathVariable Long storyId,
            @PathVariable Long nodeId, @RequestBody UpdateNodeRequest request,
            @AuthenticationPrincipal Jwt jwt) {
        StoryNodeService.UpdateResult result =
                storyNodeService.update(storyId, nodeId, currentUser.requireId(jwt),
                        request.title(), request.content());
        return switch (result.status()) {
            case SUCCESS -> ResponseEntity.ok(NodeResponse.of(result.node()));
            case INVALID -> ResponseEntity.badRequest().build();
            case NOT_FOUND -> ResponseEntity.notFound().build();
        };
    }

    /**
     * Deletes a node and its edges.
     *
     * @param storyId the story the node must belong to
     * @param nodeId the node's id
     * @param jwt the logged-in user
     * @return 204 if the node and its incoming edges were deleted, 400 if the node is the start
     *     node or still has children, 403 if the user cannot edit the story, or 404 if the story
     *     does not exist or the node is not in it
     */
    @DeleteMapping("/{nodeId}")
    public ResponseEntity<Void> deleteStoryNode(@PathVariable Long storyId,
            @PathVariable Long nodeId, @AuthenticationPrincipal Jwt jwt) {
        return switch (storyNodeService.delete(storyId, nodeId, currentUser.requireId(jwt))) {
            case SUCCESS -> ResponseEntity.noContent().build();
            case INVALID -> ResponseEntity.badRequest().build();
            case NOT_FOUND -> ResponseEntity.notFound().build();
        };
    }
}

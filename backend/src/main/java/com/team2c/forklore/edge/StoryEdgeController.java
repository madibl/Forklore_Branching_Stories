package com.team2c.forklore.edge;

import com.team2c.forklore.auth.CurrentUser;

import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/** REST endpoints for story edges, under {@code /api/stories/{storyId}/edges}. */
@RestController
@RequestMapping("/api/stories/{storyId}/edges")
public class StoryEdgeController {

    /** Longest choice text the {@code story_edges.label} column can hold. */
    static final int MAX_LABEL_LENGTH = StoryEdgeService.MAX_LABEL_LENGTH;

    
    /**
     * JSON body sent when linking two chapters that already exist.
     *
     * @param fromNodeId the chapter the reader is leaving
     * @param toNodeId the chapter the reader arrives at
     * @param label the choice text, or null when there is none
     */
    public record CreateEdgeRequest(Long fromNodeId, Long toNodeId, String label) {
    }

    /**
     * JSON body sent when the author edits a choice's text.
     *
     * @param label the new choice text; blank or omitted clears it
     */
    public record UpdateEdgeRequest(String label) {
    }

    /** JSON body returned for one choice. */
    public record EdgeResponse(Long id, Long storyId, Long fromNodeId, Long toNodeId, String label,
            int displayOrder) {

        /** Copies a saved edge into the JSON shape returned to the client. */
        public static EdgeResponse of(StoryEdge edge) {
            return new EdgeResponse(edge.getId(), edge.getStoryId(), edge.getFromNodeId(),
                    edge.getToNodeId(), edge.getLabel(), edge.getDisplayOrder());
        }
    }

    private final StoryEdgeService storyEdgeService;
    private final CurrentUser currentUser;

    /**
     * Creates the controller. Spring supplies all arguments automatically.
     *
     * @param storyEdgeService the service used to manage story edges
     * @param currentUser the service used to get the authenticated user's id
     */
    public StoryEdgeController(StoryEdgeService storyEdgeService, CurrentUser currentUser) {
        this.storyEdgeService = storyEdgeService;
        this.currentUser = currentUser;
    }

    /**
     * Lists every edge in a story, for drawing the graph.
     *
     * @param storyId the story's id
     * @return 200 with the edges, possibly empty, or 404 if the story does not exist
     * @throws ResponseStatusException with 403 if the user cannot read a private story
     */
    @GetMapping
    public ResponseEntity<List<EdgeResponse>> listEdges(@PathVariable Long storyId,
            @AuthenticationPrincipal Jwt jwt) {
        return storyEdgeService.listForStory(storyId, currentUser.requireId(jwt))
                .map(edges -> ResponseEntity.ok(edges.stream().map(EdgeResponse::of).toList()))
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    /**
     * Creates a choice between two chapters that already exist.
     *
     * <p>The new choice is placed after the choices that already leave the same chapter.
     * A request that names the same chapter twice, or a chapter from another story, is rejected.
     *
     * @param storyId the story both chapters must belong to
     * @param request the chapter being left, the chapter being arrived at, and the choice text
     * @return 201 with the choice, 400 if the request is invalid, 403 if the user cannot edit the
     *     story, or 404 if the story does not exist
     */
    @PostMapping
    public ResponseEntity<EdgeResponse> createEdge(@PathVariable Long storyId,
            @RequestBody CreateEdgeRequest request, @AuthenticationPrincipal Jwt jwt) {
        StoryEdgeService.EdgeResult result = storyEdgeService.create(storyId,
                currentUser.requireId(jwt), request.fromNodeId(),
                request.toNodeId(), request.label());
        return switch (result.status()) {
            case SUCCESS -> ResponseEntity.status(HttpStatus.CREATED)
                    .body(EdgeResponse.of(result.edge()));
            case INVALID -> ResponseEntity.badRequest().build();
            case NOT_FOUND -> ResponseEntity.notFound().build();
        };
    }

    /**
     * Changes the choice text of an edge. The chapters it connects and its place among the
     * choices leaving the same chapter are left as they are.
     *
     * @param storyId the story the edge must belong to
     * @param edgeId the edge's id
     * @param request the new choice text; blank or omitted clears it
     * @param jwt the authenticated user's JWT
     * @return 200 with the updated choice, 400 if the text is longer than
     *     {@value #MAX_LABEL_LENGTH} characters, 403 if the user cannot edit the story, or 404 if
     *     the story or edge does not exist
     */
    @PutMapping("/{edgeId}")
    public ResponseEntity<EdgeResponse> updateEdge(@PathVariable Long storyId,
            @PathVariable Long edgeId, @RequestBody UpdateEdgeRequest request,
            @AuthenticationPrincipal Jwt jwt) {
        StoryEdgeService.EdgeResult result =
                storyEdgeService.update(storyId, edgeId, currentUser.requireId(jwt),
                        request.label());
        return switch (result.status()) {
            case SUCCESS -> ResponseEntity.ok(EdgeResponse.of(result.edge()));
            case INVALID -> ResponseEntity.badRequest().build();
            case NOT_FOUND -> ResponseEntity.notFound().build();
        };
    }

    /**
     * Deletes an edge. The two nodes are left in place.
     *
     * <p>The destination must already have another incoming edge, so deleting this one cannot
     * leave it unreachable. The start node is the exception: it stays reachable with no incoming
     * edges.
     *
     * @param storyId the story the edge must belong to
     * @param edgeId the edge's id
     * @param jwt the authenticated user's JWT
     * @return 204 if deleted, 400 if the destination would be left with no incoming edge, 403 if
     *     the user cannot edit the story, or 404 if the story or edge does not exist
     */
    @DeleteMapping("/{edgeId}")
    public ResponseEntity<Void> deleteEdge(@PathVariable Long storyId, @PathVariable Long edgeId,
            @AuthenticationPrincipal Jwt jwt) {
        return switch (storyEdgeService.delete(storyId, edgeId, currentUser.requireId(jwt))) {
            case SUCCESS -> ResponseEntity.noContent().build();
            case INVALID -> ResponseEntity.badRequest().build();
            case NOT_FOUND -> ResponseEntity.notFound().build();
        };
    }
}

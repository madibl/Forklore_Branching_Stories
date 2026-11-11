package com.team2c.forklore.story;

import java.util.List;

/**
 * One page of discovery results.
 *
 * @param items the stories on this page, newest first
 * @param page the zero-based page number
 * @param size the page size that was used
 * @param totalElements how many stories match in all
 * @param totalPages how many pages there are in all
 */
public record StoryCardPage(
        List<StoryCard> items,
        int page,
        int size,
        long totalElements,
        int totalPages) {
}

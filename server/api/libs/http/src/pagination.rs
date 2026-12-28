//! Pagination, with the same clamps and the same `meta` the `NestJS` API returns.

use serde::Serialize;

/// Page and page size a listing route asked for.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Page {
    /// 1-based page number.
    pub page: i64,
    /// Rows per page.
    pub limit: i64,
    /// Rows to skip in the query.
    pub offset: i64,
}

impl Page {
    /// Rows per page when the client does not say.
    pub const DEFAULT_LIMIT: i64 = 20;
    /// Ceiling of rows per page, whatever the client asks for.
    pub const MAX_LIMIT: i64 = 100;

    /// Clamps what the client sent, the way `getPaginationOptions` does today.
    #[must_use]
    pub fn new(page: Option<i64>, limit: Option<i64>) -> Self {
        let page = page.unwrap_or(1).max(1);
        let limit = limit
            .unwrap_or(Self::DEFAULT_LIMIT)
            .clamp(1, Self::MAX_LIMIT);

        Self {
            page,
            limit,
            offset: (page - 1) * limit,
        }
    }

    /// Builds the `meta` of a listing answer.
    #[must_use]
    pub fn meta(self, total: i64) -> PaginationMeta {
        let total_pages = if self.limit == 0 {
            0
        } else {
            (total + self.limit - 1) / self.limit
        };

        PaginationMeta {
            total,
            page: self.page,
            limit: self.limit,
            total_pages,
            has_next: self.page < total_pages,
            has_prev: self.page > 1,
        }
    }
}

/// `meta` of a listing answer.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PaginationMeta {
    /// Rows that match the filter, in the whole table.
    pub total: i64,
    /// 1-based page returned.
    pub page: i64,
    /// Rows per page that was applied.
    pub limit: i64,
    /// Number of pages with the applied page size.
    pub total_pages: i64,
    /// Whether there is a page after this one.
    pub has_next: bool,
    /// Whether there is a page before this one.
    pub has_prev: bool,
}

/// A page of rows with its `meta`.
#[derive(Debug, Clone, Serialize)]
pub struct Paginated<T> {
    /// Rows of this page.
    pub data: Vec<T>,
    /// Position of the page in the whole result.
    pub meta: PaginationMeta,
}

impl<T> Paginated<T> {
    /// Builds the answer of a listing route.
    #[must_use]
    pub fn new(data: Vec<T>, page: Page, total: i64) -> Self {
        Self {
            data,
            meta: page.meta(total),
        }
    }
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use serde_json::json;

    use super::{Page, Paginated};

    #[test]
    fn defaults_are_page_one_with_twenty_rows() {
        let page = Page::new(None, None);
        assert_eq!(page.page, 1);
        assert_eq!(page.limit, 20);
        assert_eq!(page.offset, 0);
    }

    #[test]
    fn clamps_like_the_nest_api() {
        assert_eq!(Page::new(Some(0), Some(0)).page, 1);
        assert_eq!(Page::new(Some(0), Some(0)).limit, 1);
        assert_eq!(Page::new(Some(-4), Some(500)).limit, Page::MAX_LIMIT);
        assert_eq!(Page::new(Some(3), Some(20)).offset, 40);
    }

    #[test]
    fn meta_counts_pages_and_edges() {
        let meta = Page::new(Some(2), Some(20)).meta(45);
        assert_eq!(meta.total_pages, 3);
        assert!(meta.has_next);
        assert!(meta.has_prev);

        let last = Page::new(Some(3), Some(20)).meta(45);
        assert!(!last.has_next);

        let single = Page::new(None, Some(20)).meta(0);
        assert_eq!(single.total_pages, 0);
        assert!(!single.has_next);
        assert!(!single.has_prev);
    }

    #[test]
    fn serializes_meta_in_camel_case() {
        let answer = Paginated::new(vec![json!({ "id": 1 })], Page::new(None, None), 1);
        let value = serde_json::to_value(&answer).unwrap();

        assert_eq!(value["meta"]["totalPages"], json!(1));
        assert_eq!(value["meta"]["hasNext"], json!(false));
        assert_eq!(value["data"][0]["id"], json!(1));
    }
}

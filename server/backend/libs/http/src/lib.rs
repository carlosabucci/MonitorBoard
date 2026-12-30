//! HTTP contract shared by every service.
//!
//! The shapes here are the ones the desktop app already parses from the `NestJS`
//! API: the success envelope, the error body, the pagination `meta` and the
//! `x-request-id` header. A service composes them; it does not redefine them.

pub mod auth;
pub mod body;
pub mod envelope;
pub mod error;
pub mod https;
pub mod pagination;
pub mod ratelimit;
pub mod request_id;
pub mod security;
pub mod time;

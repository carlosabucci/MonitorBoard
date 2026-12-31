//! Response types of the service, re-exported from the module that owns them.
//!
//! O manifesto não tem dto próprio de propósito: o `NestJS` devolve o arquivo lido, sem
//! mapear campo, e um tipo aqui descartaria chave nova que o updater passasse a ler. O
//! corpo é o `serde_json::Value` do arquivo.

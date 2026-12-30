/**
 * Ponto de entrada do ui-kit.
 *
 * Regra do pacote: primitivo daqui não conhece tela, rota nem chamada de API.
 * Ele recebe props e devolve markup + estilo. Se precisar de dado, quem usa
 * passa por prop.
 */

import "./base.css";

export { duration, easing, motion, spring, transition } from "./tokens";

/**
 * A marca do app em PNG, importada em vez de servida de `public/`: a URL sai do
 * bundler (com hash), então nada em `public/` e nada de storage para uma imagem
 * de 4 kB que o próprio pacote carrega.
 */
export { default as logoPreto } from "./assets/logo-preto.png";
export { default as logoBranco } from "./assets/logo-branco.png";

export { useReducedMotion } from "./useReducedMotion";
export type { DurationToken, EasingToken } from "./tokens";

export { Button } from "./Button";
export type { ButtonProps } from "./Button";

export { IconButton } from "./IconButton";
export type { IconButtonProps } from "./IconButton";

export { Menu } from "./Menu";
export type { MenuProps, MenuItem } from "./Menu";

export { Modal } from "./Modal";
export type { ModalProps } from "./Modal";

export { EmptyState } from "./EmptyState";
export type { EmptyStateProps } from "./EmptyState";

export { Field } from "./Field";
export type { FieldProps } from "./Field";

export { Select } from "./Select";
export type { SelectProps, SelectOpcao } from "./Select";

export { Checkbox, Radio } from "./Escolha";
export type { CheckboxProps, RadioProps } from "./Escolha";

export { Shimmer } from "./Shimmer";
export type { ShimmerProps, ShimmerRaio } from "./Shimmer";

export { Skeleton } from "./Skeleton";
export type { SkeletonProps } from "./Skeleton";

export { ToastProvider, useToast } from "./Toast";
export type { ToastEntrada, ToastTom } from "./Toast";

export { Tabs } from "./Tabs";
export type { TabsProps, Aba } from "./Tabs";

export { Tooltip } from "./Tooltip";
export type { TooltipProps } from "./Tooltip";

export { Table } from "./Table";
export type { TableProps, Coluna, Ordenacao } from "./Table";

export { Card } from "./Card";

export { CabecalhoPagina, ConteudoDaPagina, PilulaFiltro } from "./Pagina";
export { CabecalhoFaixa, IconeGrade } from "./CabecalhoFaixa";
export type { CabecalhoFaixaProps } from "./CabecalhoFaixa";
export { Segmentado } from "./Segmentado";
export type { OpcaoSegmentado, SegmentadoProps } from "./Segmentado";
export type { CabecalhoPaginaProps, PilulaFiltroProps } from "./Pagina";

export { GraficoLinhas } from "./GraficoLinhas";
export type { GraficoLinhasProps, SerieLinha } from "./GraficoLinhas";

export { Rosca } from "./Rosca";
export type { RoscaProps, FatiaRosca } from "./Rosca";

export { ColunaKanban, CartaoKanban } from "./Kanban";
export type { ColunaKanbanProps, CartaoKanbanProps } from "./Kanban";

export { Grade, grade } from "./Grade";
export type { GradeProps, GradeVariante } from "./Grade";

export { CartaoPainel, CartaoNumero, FaiscaSerie, FaiscaForma, FAISCAS, cartaoPainel } from "./Cartao";
export type { CartaoPainelProps, CartaoNumeroProps } from "./Cartao";
export type { CardProps } from "./Card";

export { CardTitulo } from "./CardTitulo";
export type { CardTituloProps } from "./CardTitulo";

export { BarraProgresso } from "./BarraProgresso";
export type { BarraProgressoProps } from "./BarraProgresso";

export { ListaComBarra } from "./ListaComBarra";
export type { ListaComBarraProps, ItemComBarra } from "./ListaComBarra";

export { TabelaGrade } from "./TabelaGrade";
export type { TabelaGradeProps } from "./TabelaGrade";
export { Avatar, AvatarGroup, iniciaisDe } from "./Avatar";
export type { AvatarProps, AvatarGroupProps, AvatarTamanho, AvatarStatus } from "./Avatar";

export { Badge } from "./Badge";
export type { BadgeProps, BadgeTom, BadgeTamanho } from "./Badge";

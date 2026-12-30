import { ApiProperty } from '@nestjs/swagger';

/** Uma transação financeira como a API devolve (#837). */
export class TransacaoRespostaDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ example: 'Assinatura do plano anual' })
  description: string;

  @ApiProperty({ example: 2490, description: 'Valor absoluto: o sinal vem do `type`.' })
  amount: number;

  @ApiProperty({ enum: ['revenue', 'expense', 'transfer'], example: 'revenue' })
  type: string;

  @ApiProperty({ example: 'Receita recorrente' })
  category: string;

  @ApiProperty({ example: 'Assinatura' })
  tag: string;

  @ApiProperty({ example: 'var(--green)' })
  tagColor: string;

  @ApiProperty({ enum: ['paid', 'pending'], nullable: true, example: 'paid' })
  status: string | null;

  @ApiProperty({ example: '28 de dez.', description: 'Data já formatada para a tela.' })
  date: string;

  @ApiProperty({ example: '2026-12-28T00:00:00.000Z', description: 'O instante: quem precisa ordenar ou filtrar usa este.' })
  rawDate: string;

  @ApiProperty({ example: '+R$ 2.490', description: 'Valor com sinal e moeda, pronto para a tela.' })
  val: string;

  @ApiProperty({ nullable: true })
  createdById: string | null;

  @ApiProperty({ example: '2026-12-28T12:00:00.000Z' })
  createdAt: Date;
}

/** Um mês da tendência. */
export class PontoDaTendenciaDto {
  @ApiProperty({ example: 'dez. 26' })
  month: string;

  @ApiProperty({ example: 48200 })
  revenue: number;

  @ApiProperty({ example: 31400 })
  expenses: number;

  @ApiProperty({ example: 16800 })
  profit: number;

  @ApiProperty({ example: 35, description: 'Margem do mês, em pontos percentuais.' })
  margin: number;
}

/** Uma fatia do breakdown de despesas. */
export class CategoriaDoBreakdownDto {
  @ApiProperty({ example: 'Infraestrutura' })
  category: string;

  @ApiProperty({ example: 8200 })
  val: number;

  @ApiProperty({ example: 26, description: 'Quanto do total de despesas esta categoria representa.' })
  pct: number;
}

/** Os quatro números do topo da tela financeira. */
export class KpisFinanceirosDto {
  @ApiProperty({ example: 48200, description: 'Receita do período.' })
  mrr: number;

  @ApiProperty({ example: 578400, description: 'Receita anualizada (mrr × 12).' })
  arr: number;

  @ApiProperty({ example: 31400 })
  expenses: number;

  @ApiProperty({ example: 16800 })
  profit: number;

  @ApiProperty({ example: 35 })
  profitMargin: number;
}

/** `GET /finances/overview`: KPIs, tendência, últimas transações e breakdown (#837). */
export class VisaoGeralFinanceiraRespostaDto {
  @ApiProperty({ type: KpisFinanceirosDto })
  kpis: KpisFinanceirosDto;

  @ApiProperty({ type: [PontoDaTendenciaDto] })
  trend: PontoDaTendenciaDto[];

  @ApiProperty({ type: [TransacaoRespostaDto], description: 'As 20 mais recentes.' })
  transactions: TransacaoRespostaDto[];

  @ApiProperty({ type: [CategoriaDoBreakdownDto] })
  byCategory: CategoriaDoBreakdownDto[];
}

/** `GET /finances/health`: os cartões de saúde financeira (#837). */
export class SaudeFinanceiraRespostaDto {
  @ApiProperty({ example: 48200 })
  revenue: number;

  @ApiProperty({ example: 31400 })
  expenses: number;

  @ApiProperty({ example: 16800 })
  profit: number;

  @ApiProperty({ example: 35 })
  margin: number;

  @ApiProperty({ example: 4950, description: 'Custo de folha por pessoa.' })
  costPerEmployee: number;

  @ApiProperty({ example: 21 })
  headcount: number;

  @ApiProperty({ example: 78, description: 'De 0 a 100: margem, eficiência de folha e base.' })
  healthScore: number;

  @ApiProperty({ nullable: true, example: 160.5, description: 'Meses de caixa no ritmo de despesa atual. Nulo sem despesa.' })
  runway: number | null;
}

/** Uma pessoa na folha. */
export class MembroDaFolhaDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ example: 'Ana Ribeiro' })
  name: string;

  @ApiProperty({ example: 'AR' })
  initials: string;

  @ApiProperty({ example: 'linear-gradient(135deg,#6d5efc,#b18cff)' })
  avatarGradient: string;

  @ApiProperty({ example: 'Design' })
  dept: string;

  @ApiProperty({ example: 'owner', description: 'Cargo interno.' })
  role: string;

  @ApiProperty({ example: 30200 })
  salary: number;

  @ApiProperty({ example: 4680 })
  bonus: number;

  @ApiProperty({ example: 0 })
  commission: number;

  @ApiProperty({ example: 3624 })
  benefits: number;

  @ApiProperty({ enum: ['active'], example: 'active' })
  status: string;

  @ApiProperty({ example: 88, description: 'De 0 a 100.' })
  performance: number;

  @ApiProperty({ example: '2025-03-02' })
  hireDate: string;

  @ApiProperty({ example: 'DES-001' })
  costCenter: string;

  @ApiProperty({ example: 38504, description: 'Salário + bônus + comissão + benefícios.' })
  totalCost: number;
}

/** O resumo da folha. */
export class ResumoDaFolhaDto {
  @ApiProperty({ example: 412300 })
  totalPayroll: number;

  @ApiProperty({ example: 19600 })
  avgSalary: number;

  @ApiProperty({ example: 84 })
  avgPerformance: number;

  @ApiProperty({ example: 12, description: 'Quanto a folha representa da receita.' })
  payrollPctRevenue: number;

  @ApiProperty({ example: 21 })
  headcount: number;
}

/** `GET /finances/payroll`: a folha e o resumo (#837). */
export class FolhaRespostaDto {
  @ApiProperty({ type: [MembroDaFolhaDto] })
  members: MembroDaFolhaDto[];

  @ApiProperty({ type: ResumoDaFolhaDto })
  summary: ResumoDaFolhaDto;
}

/** `GET /finances/transactions`: a página de transações (#837). */
export class PaginaDeTransacoesRespostaDto {
  @ApiProperty({ type: [TransacaoRespostaDto] })
  data: TransacaoRespostaDto[];

  @ApiProperty({ example: 132 })
  total: number;

  @ApiProperty({ example: 1 })
  page: number;

  @ApiProperty({ example: 20 })
  limit: number;

  @ApiProperty({ example: 7 })
  pages: number;
}

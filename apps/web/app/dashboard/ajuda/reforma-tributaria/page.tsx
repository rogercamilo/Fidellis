'use client';

import { PageHeader } from '../../../components/Fiori';
import { Panel } from '../../../components/Panel';
import { TermHint } from '../../../components/TermHint';
import { IconCheck, IconInfo, IconScale } from '../../../components/icons';

export default function ReformaTributariaPage() {
  return (
    <div className="home-v2">
      <PageHeader
        title="Entenda a Reforma Tributária"
        subtitle="O que muda — e o que não muda — para a sua comunidade."
      />

      {/* Mensagem canônica: tranquiliza primeiro (tom de cuidado, não de alarme). */}
      <section className="rt-hero rise" aria-label="Resumo da reforma">
        <span className="rt-hero-ico" aria-hidden="true"><IconScale size={28} /></span>
        <p className="rt-hero-lead">
          <strong>Sua comunidade continua imune<TermHint term="imune" /> no que recebe.</strong> Dízimo, oferta,
          doação e coleta <strong>não</strong> têm imposto da reforma (IBS/CBS<TermHint term="ibsCbs" />). O que muda
          é o <strong>custo do que você compra</strong> e, se houver, a receita de{' '}
          <strong>atividade econômica<TermHint term="atividadeEconomica" /></strong> (venda, serviço, aluguel).
        </p>
      </section>

      <section className="home-sec rise rise-2">
        <Panel title="O que muda — e o que não muda">
          <div className="grid cols-2 rt-pair" style={{ alignItems: 'start' }}>
            <div>
              <h4 className="rt-col-title">Não muda</h4>
              <ul className="rt-list">
            <li><span className="rt-ok" aria-hidden="true"><IconCheck size={18} /></span>
              As <strong>contribuições</strong> (dízimo, oferta, doação, coleta) seguem <strong>imunes</strong> — a
              reforma não cobra imposto sobre o que a comunidade recebe dos fiéis.
            </li>
            <li><span className="rt-ok" aria-hidden="true"><IconCheck size={18} /></span>
              A <strong>imunidade dos templos</strong> permanece (Constituição, art. 150). Você não passa a
              "pagar imposto sobre o dízimo".
            </li>
            <li><span className="rt-ok" aria-hidden="true"><IconCheck size={18} /></span>
              A forma de <strong>receber e prestar contas</strong> continua a mesma — com a ajuda do Fidellis para
              manter tudo organizado.
            </li>
              </ul>
            </div>
            <div>
              <h4 className="rt-col-title">Muda</h4>
              <ul className="rt-list">
                <li><span className="rt-dot" aria-hidden="true" />
                  <strong>O custo do que você compra pode subir.</strong> Os novos impostos (IBS/CBS<TermHint term="ibsCbs" />)
                  entram no preço das aquisições. A comunidade não credita esse imposto — ele vira custo cheio.
                </li>
                <li><span className="rt-dot" aria-hidden="true" />
                  <strong>Atividade econômica<TermHint term="atividadeEconomica" /> é tributável.</strong> Se a comunidade
                  vende produtos, presta serviços ou aluga algo (com contrapartida), essa receita entra no regime geral —
                  diferente da contribuição.
                </li>
              </ul>
            </div>
          </div>
        </Panel>
      </section>

      <div className="grid cols-2 rise rise-3" style={{ marginTop: '1rem', alignItems: 'stretch' }}>
        <Panel title="E os prazos?">
          <p className="rt-note" role="note">
            <span className="rt-note-ico" aria-hidden="true"><IconInfo size={18} /></span>
            <span>
              A reforma entra <strong>aos poucos</strong> e <strong>várias regras ainda estão em definição</strong>
              {' '}(as leis complementares seguem em tramitação). O Fidellis acompanha e se ajusta conforme a norma se
              fecha. Por ora, o que já vale e te protege é <strong>separar o que é imune do que é tributável</strong> —
              é isso que as Demonstrações mostram.
            </span>
          </p>
        </Panel>

        <Panel title="Quem faz o quê">
          <p className="rt-sign" style={{ margin: 0 }}>
            A <strong>contabilidade formal</strong> continua com o seu <strong>contador</strong>. O Fidellis te ajuda a
            <strong> entender</strong> a reforma e a <strong>separar</strong> imune × tributável, para a prestação de
            contas ficar clara e segura.
          </p>
        </Panel>
      </div>
    </div>
  );
}

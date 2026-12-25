// Guía sin conexión. Cada afirmación sale de docs/rigor.md: si cambias una, cámbiala allí también.
import { useEffect, useRef } from 'preact/hooks';
import { Hoja } from '../components/Hoja';
import { Pandito } from '../components/Pandito';
import { TEST_ADVICE } from '../lib/cycle';

const PHASES = [
  ['Menstrual', 'Tu cuerpo renueva el interior del útero. Suele durar entre 2 y 7 días.'],
  ['Folicular', 'Un óvulo se prepara para salir. Es la parte del ciclo que más cambia de un mes a otro.'],
  ['Ovulatoria', 'Hacia estos días podría salir el óvulo. Solo con el calendario no se puede saber el día exacto.'],
  ['Lútea', 'El útero se prepara por si hay embarazo. Suele durar unos 12 días, aunque entre 7 y 17 también se ve.'],
];

const NOW = [
  ['Te pasan varias de estas a la vez', 'Dolor de vientre brusco e intenso, mucho mareo o desmayo, náuseas, mucha palidez. Puede ser un embarazo fuera del útero.'],
  ['Te pasa cualquiera de estas', 'Confusión o te cuesta hablar; piel, labios o lengua azulados, grises, pálidos o a manchas; una erupción que no se borra al apretarla con un vaso; te cuesta respirar o respiras muy rápido; se te pela la piel en zonas grandes. Puede ser un shock tóxico: es raro, pero grave. Si llevas tampón o copa, quítatelo y dilo.'],
];

const SOON = [
  ['Falta, sangrado raro y dolor', 'Te ha faltado una regla, tienes un sangrado raro y te duele el vientre o la punta del hombro. Puede ser un embarazo fuera del útero, aunque no tengas una prueba positiva.'],
  ['Malestar con tampón o copa', 'Cualquiera de estas: fiebre, escalofríos con dolor muscular, vómitos y diarrea, o una erupción. Quítatelo y dilo al llamar.'],
  ['Mucho sangrado y mareo', 'Sangras mucho y te mareas o se te acelera el pulso.'],
  ['Dolor que no cede', 'El dolor es muy fuerte y los analgésicos no ayudan.'],
];

const VISIT = [
  ['Sangrado abundante', 'Cambias compresa o tampón cada 1 o 2 horas, la regla dura más de 7 días, hay coágulos de más de 2,5 cm o te impide hacer tu vida.'],
  ['Dolor', 'Te impide hacer tu día a día, va a más o aparece al tener relaciones, orinar o ir al baño.'],
  ['Sin regla', 'Llevas 3 meses sin ella y no hay embarazo ni lactancia, o a los 15 años aún no ha llegado.'],
  ['Ciclos muy cortos o largos', 'Suelen durar menos de 21 días o más de 35 (45 en los primeros años).'],
  ['Sangrado entre reglas o tras las relaciones', 'No suele ser grave, pero consúltalo siempre.'],
  ['Tras la menopausia', 'Cualquier sangrado, aunque sea poco y una sola vez.'],
];

const NHS = 'https://www.nhs.uk/';
const DOI = 'https://doi.org/';
const SOURCES: [string, string][] = [
  ['NHS: la regla', NHS + 'conditions/periods/'],
  ['NHS: fertilidad y ciclo', NHS + 'conditions/periods/fertility-in-the-menstrual-cycle/'],
  ['NHS: regla que falta o se retrasa', NHS + 'symptoms/missed-or-late-periods/'],
  ['NHS: reglas irregulares', NHS + 'conditions/irregular-periods/'],
  ['NHS: reglas abundantes', NHS + 'conditions/heavy-periods/'],
  ['NHS: dolor de regla', NHS + 'symptoms/period-pain/'],
  ['NHS: sangrado entre reglas', NHS + 'symptoms/vaginal-bleeding-between-periods-or-after-sex/'],
  ['NHS: sangrado tras la menopausia', NHS + 'symptoms/post-menopausal-bleeding/'],
  ['NHS: embarazo fuera del útero', NHS + 'conditions/ectopic-pregnancy/'],
  ['NHS: shock tóxico', NHS + 'conditions/toxic-shock-syndrome/'],
  ['Comisión Europea: el 112', 'https://digital-strategy.ec.europa.eu/en/policies/112'],
  ['NHS: prueba de embarazo', NHS + 'pregnancy/trying-for-a-baby/doing-a-pregnancy-test/'],
  ['ACOG: sangrado anormal', 'https://www.acog.org/womens-health/faqs/abnormal-uterine-bleeding'],
  ['ACOG: la primera regla', 'https://www.acog.org/womens-health/faqs/your-first-period'],
  ['Office on Women’s Health: tu ciclo', 'https://womenshealth.gov/menstrual-cycle/your-menstrual-cycle'],
  ['NICE: endometriosis', 'https://www.nice.org.uk/guidance/ng73/chapter/Recommendations'],
  ['Guía internacional de 2023 sobre ovario poliquístico', DOI + '10.1210/clinem/dgad463'],
  ['Más de 600.000 ciclos reales (Bull, 2019)', DOI + '10.1038/s41746-019-0152-7'],
  ['Los días fértiles (Wilcox, 2000)', DOI + '10.1136/bmj.321.7271.1259'],
  ['Apps y ovulación (Johnson, 2018)', DOI + '10.1080/03007995.2018.1475348'],
  ['Cuánto varían los ciclos (Malliou-Becher, 2026)', DOI + '10.1093/humrep/deag057'],
  ['Sangrado y fases del ciclo (Najmabadi, 2020)', DOI + '10.1111/ppe.12644'],
];

const Facts = ({ items }: { items: string[][] }) => (
  <dl>
    {items.map(([name, text]) => (
      <div key={name}><dt>{name}</dt><dd>{text}</dd></div>
    ))}
  </dl>
);

/** Lleva a un apartado, con el foco en su título. */
function jump(title: HTMLElement) {
  title.scrollIntoView({ block: 'start' });
  title.focus({ preventScroll: true });
}

/** Apartados en los que se puede abrir: cómo se calcula y cuándo consultar. */
export type Part = 'why' | 'visit';

/** `at`: el apartado en que se abre; si no, por el principio. */
export function Guia({ at, onPause, onClose }: { at?: Part; onPause: () => void; onClose: () => void }) {
  const visit = useRef<HTMLHeadingElement>(null);
  const reason = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (at) jump((at === 'why' ? reason : visit).current!);
  }, []);
  return (
    <Hoja title="Guía" class="guia" onClose={onClose}>
      <Pandito size={64} label="" />
      <button class="guia__jump" onClick={() => jump(visit.current!)}>
        <strong>¿Algo te preocupa?</strong> Ve a cuándo consultar
      </button>

      <h3>Las fases</h3>
      <Facts items={PHASES} />
      <p>La regla la anotas tú. Las demás fases las deduzco del calendario: por eso llevan «estimada». Si tus ciclos duran menos de 21 días o más de 35, o varían mucho, solo nombro la menstrual.</p>

      <h3 ref={reason} tabIndex={-1}>Por qué es una estimación</h3>
      <p>Miro cuánto duraron tus últimos ciclos, hasta seis. El cuerpo no es un reloj: es común que varíen una semana o más a lo largo del año. Por eso te doy un margen de días y no una fecha exacta.</p>
      <p>Un manchado no cuenta como inicio de la regla. Si me equivoco con una regla, corrígelo en ese día o en Ciclos: lo que anotaste no cambia.</p>

      <h3>Cuándo es mejor no estimar</h3>
      <p>Con anticoncepción hormonal, embarazo, posparto, lactancia o perimenopausia mis cuentas pueden no valer. Con la píldora combinada, por ejemplo, hay sangrados que parecen una regla.</p>
      <p>Puedes pedirme que no estime. Tu diario y tu historial siguen igual.</p>
      <button class="btn" onClick={(e) => { e.currentTarget.closest('dialog')!.close(); onPause(); }}>Ir a «Ahora no estimar»</button>

      <h3>Ventana fértil</h3>
      <p><strong>No sirve para evitar un embarazo.</strong> Es una estimación por calendario: puedes ser fértil fuera de estos días.</p>
      <p>Si buscas embarazo y tus reglas son irregulares, puede ayudar tener relaciones cada 2 o 3 días durante todo el ciclo.</p>

      <h3>Si la regla se retrasa</h3>
      <p>Solo te lo digo cuando ya pasó todo el margen. Es frecuente que varíe. {TEST_ADVICE}</p>

      <h3 ref={visit} tabIndex={-1}>Cuándo consultar</h3>
      <p>Esto no es un diagnóstico. Si algo te preocupa, consultar siempre es buena idea.</p>
      <div class="guia__soon">
        <h4>Llama al 112 o ve a urgencias si…</h4>
        <p>El 112 vale en España y en toda la Unión Europea. En otro país, llama a su número de emergencias.</p>
        <Facts items={NOW} />
      </div>
      <h4>Que te atiendan cuanto antes si…</h4>
      <Facts items={SOON} />
      <h4>Pide cita si…</h4>
      <Facts items={VISIT} />

      <h3>De dónde sale</h3>
      <p>Las fuentes se revisaron en diciembre de 2026. Esta guía no la ha revisado un profesional sanitario. Los límites que no fija ninguna fuente los hemos elegido nosotros.</p>
      <p>Los enlaces se abren fuera de la app y necesitan conexión. No envían nada de lo que anotas. Casi todos están en inglés.</p>
      <ul class="guia__links">
        {SOURCES.map(([name, url]) => (
          <li key={url}><a href={url} target="_blank" rel="noopener noreferrer">{name}</a></li>
        ))}
      </ul>
      <form method="dialog" class="guia__foot"><button class="btn btn--primary">Cerrar guía</button></form>
    </Hoja>
  );
}

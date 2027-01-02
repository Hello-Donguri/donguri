"use client";

import * as React from "react";

export type DuckOnThePhoneProps = Omit<
  React.SVGProps<SVGSVGElement>,
  "title"
> & {
  title?: string;
  quackText?: string;
  background?: string;
};

const bobDuration = 3000;
const quackDuration = 1100;

const animationStyles = `
  .phone-duck-bob {
    transform-box: view-box;
    transform-origin: 620px 1038px;
  }

  .phone-duck-bob[data-active] {
    animation: phone-duck-bob ${bobDuration}ms ease-in-out both;
  }

  .phone-duck-mouth {
    transform-box: view-box;
    transform-origin: 422px 487px;
    transform: scaleY(0);
  }

  .phone-duck-mouth[data-active] {
    animation: phone-duck-mouth ${quackDuration}ms ease-in-out both;
  }

  .phone-duck-mouth[data-quacks="2"] {
    animation-name: phone-duck-double-mouth;
  }

  .phone-duck-mouth[data-quacks="3"] {
    animation-name: phone-duck-triple-mouth;
  }

  .phone-duck-quack {
    transform-box: view-box;
    transform-origin: 264px 457px;
    opacity: 0;
  }

  .phone-duck-quack[data-active] {
    animation: phone-duck-quack ${quackDuration}ms ease-out both;
  }

  .phone-duck-quack[data-stacked] {
    animation-name: phone-duck-quack-stack;
  }

  .phone-duck-quack-line {
    animation: phone-duck-quack-line 120ms ease-out 190ms both;
  }

  .phone-duck-quack-line:nth-child(2) {
    animation-delay: 465ms;
  }

  .phone-duck-quack-line:nth-child(3) {
    animation-delay: 690ms;
  }

  @keyframes phone-duck-bob {
    0%, 9%, 72%, 100% { transform: translateY(0) scale(1); }
    22% { transform: translateY(5px) scale(1.002, .997); }
    33% { transform: translateY(-9px) scale(.999, 1.002); }
    46% { transform: translateY(2px) scale(1.001, .999); }
    56% { transform: translateY(-1px) scale(1); }
  }

  @keyframes phone-duck-mouth {
    0%, 24%, 50%, 62%, 100% { transform: scaleY(0); }
    32% { transform: scaleY(1); }
    42% { transform: scaleY(.55); }
    56% { transform: scaleY(.34); }
  }

  @keyframes phone-duck-double-mouth {
    0%, 16%, 38%, 44%, 66%, 100% { transform: scaleY(0); }
    24%, 49% { transform: scaleY(1); }
    31%, 57% { transform: scaleY(.55); }
  }

  @keyframes phone-duck-triple-mouth {
    0%, 16%, 38%, 44%, 63%, 65%, 86%, 100% { transform: scaleY(0); }
    24%, 49%, 70% { transform: scaleY(1); }
    31%, 57%, 78% { transform: scaleY(.55); }
  }

  @keyframes phone-duck-quack {
    0%, 29% { opacity: 0; transform: translate(-28px, -38px) scale(.45); }
    36% { opacity: 1; transform: translate(-59px, -63px) scale(.93); }
    48% { opacity: 1; transform: translate(-70px, -95px) scale(1.08); }
    64% { opacity: 1; transform: translate(-77px, -115px) scale(1); }
    81%, 100% { opacity: 0; transform: translate(-93px, -149px) scale(1); }
  }

  @keyframes phone-duck-quack-stack {
    0%, 16% { opacity: 1; transform: translate(0, 0); }
    80% { opacity: 1; transform: translate(-21px, -52px); }
    100% { opacity: 0; transform: translate(-30px, -72px); }
  }

  @keyframes phone-duck-quack-line {
    from { opacity: 0; }
    to { opacity: 1; }
  }

  @media (prefers-reduced-motion: reduce) {
    .phone-duck-bob[data-active],
    .phone-duck-mouth[data-active],
    .phone-duck-quack[data-active],
    .phone-duck-quack-line {
      animation: none;
    }

    .phone-duck-mouth {
      transform: none;
    }

    .phone-duck-quack {
      opacity: 1;
      transform: translate(-55px, -57px) scale(.85);
    }
  }
`;

type PulseTiming = {
  firstDelay: readonly [number, number];
  pause: readonly [number, number];
  duration: number;
};

function schedulePulses(
  setActive: (active: boolean) => void,
  timing: PulseTiming,
) {
  let timer: number;
  const randomDelay = ([min, max]: readonly [number, number]) =>
    min + Math.random() * (max - min);

  const play = () => {
    setActive(true);
    timer = window.setTimeout(() => {
      setActive(false);
      timer = window.setTimeout(play, randomDelay(timing.pause));
    }, timing.duration);
  };

  timer = window.setTimeout(play, randomDelay(timing.firstDelay));
  return () => window.clearTimeout(timer);
}

export default function DuckOnThePhone({
  title = "Duck saying quack on a smartphone",
  quackText = "Quack!",
  background = "transparent",
  width = "100%",
  height = "auto",
  ...svgProps
}: DuckOnThePhoneProps) {
  const [isBobbing, setIsBobbing] = React.useState(false);
  const [quackCount, setQuackCount] = React.useState(0);
  const isQuacking = quackCount > 0;
  const hasQuackStack = quackCount > 1;
  const stackedQuackText = quackText === "Quack!" ? "Quack" : quackText;
  const instanceId = React.useId();
  const titleId = `${instanceId}-title`;
  const outlineId = `${instanceId}-outline`;
  const clipId = `${instanceId}-clip`;

  React.useEffect(() => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let stopBob: (() => void) | undefined;
    let stopQuack: (() => void) | undefined;

    const updateMotion = () => {
      stopBob?.();
      stopQuack?.();
      setIsBobbing(false);
      setQuackCount(0);

      if (reducedMotion.matches) return;

      stopBob = schedulePulses(setIsBobbing, {
        firstDelay: [2200, 4200],
        pause: [2500, 5500],
        duration: bobDuration,
      });
      stopQuack = schedulePulses(
        (active) => {
          if (!active) {
            setQuackCount(0);
            return;
          }

          const roll = Math.random();
          if (roll < 0.04) setQuackCount(3);
          else if (roll < 0.4) setQuackCount(2);
          else setQuackCount(1);
        },
        {
          firstDelay: [350, 800],
          pause: [450, 1400],
          duration: quackDuration,
        },
      );
    };

    updateMotion();
    reducedMotion.addEventListener("change", updateMotion);
    return () => {
      stopBob?.();
      stopQuack?.();
      reducedMotion.removeEventListener("change", updateMotion);
    };
  }, []);

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 1254 1254"
      width={width}
      height={height}
      role="img"
      aria-labelledby={titleId}
      {...svgProps}
    >
      <title id={titleId}>{title}</title>
      <style>{animationStyles}</style>

      <defs>
        <path
          id={outlineId}
          d="M488 286
          C450 311 424 362 419 411
          C417 452 437 494 449 528
          C439 568 431 613 427 644
          C382 698 355 779 362 851
          C368 938 416 1002 483 1029
          C552 1058 668 1071 749 1044
          C826 1023 891 965 906 866
          C920 777 883 687 825 632
          C825 549 817 463 798 393
          C773 350 574 254 488 286Z"
        />
        <clipPath id={clipId}>
          <use href={`#${outlineId}`} />
        </clipPath>
      </defs>

      <rect width="1254" height="1254" fill={background} />

      <g
        fill="#feba42"
        stroke="#4d1708"
        strokeWidth="16"
        strokeLinejoin="round"
      >
        <path
          d="M483 975L483 1063
          C442 1071 399 1080 393 1105
          C385 1127 418 1139 448 1117
          C438 1133 459 1148 484 1137
          C515 1122 529 1128 548 1122
          C581 1113 579 1086 540 1064L540 975Z"
        />
        <path
          d="M686 975L686 1073
          C657 1081 626 1097 623 1117
          C619 1139 653 1149 679 1127
          C684 1161 735 1165 746 1128
          C761 1151 799 1146 801 1121
          C805 1103 779 1084 749 1073L749 975Z"
        />
      </g>

      <g
        className="phone-duck-bob"
        data-active={isBobbing || undefined}
        stroke="#4d1708"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <g strokeWidth="15">
          <path
            fill="#6c3e29"
            d="M888 767
            C918 737 949 725 961 735
            C981 744 979 771 956 798
            C978 788 1001 787 1010 804
            C1021 827 989 860 960 868
            C986 871 1007 887 1005 907
            C1002 928 971 939 945 935
            C962 945 970 959 961 976
            C949 994 926 990 909 981
            C914 1001 892 1015 874 1009
            C858 1005 847 991 839 976Z"
          />
          <path
            fill="#fff3db"
            d="M433 660
            C397 673 346 704 318 754
            C296 794 306 828 331 813
            C324 846 342 862 367 870
            C397 879 425 857 445 824Z"
          />
        </g>

        <g>
          <use href={`#${outlineId}`} fill="#fff3db" stroke="none" />
          <g clipPath={`url(#${clipId})`} stroke="none">
            <path
              fill="#a75331"
              d="M361 618H911V797
              C831 769 737 817 654 847
              C552 884 461 906 358 845Z"
            />
            <path
              fill="#fff3db"
              d="M400 565H852V610
              C743 667 566 682 428 628Z"
            />
            <path
              fill="#9ea551"
              d="M399 260H838V583
              C727 637 555 646 433 599L399 566Z"
            />
          </g>
          <use href={`#${outlineId}`} fill="none" strokeWidth="16" />
        </g>

        <g fill="#ca6024" strokeWidth="16">
          <path
            d="M737 154
            C717 143 679 129 676 112
            C672 89 695 78 716 88
            C755 106 779 113 812 123
            C838 131 848 151 823 166
            C801 179 770 171 737 154Z"
          />
          <path
            d="M472 300
            C429 275 454 218 505 198
            C554 147 611 132 661 136
            C746 136 834 184 849 282
            C870 305 881 339 864 379
            C851 408 829 428 808 424
            L798 394
            C765 354 657 306 590 289
            C543 277 503 277 472 300Z"
          />
          <path
            fill="none"
            strokeWidth="12"
            d="M535 174
            C607 158 748 191 849 282
            M476 220
            C584 190 809 282 868 369"
          />
        </g>

        <ellipse
          cx="643.5"
          cy="466"
          rx="39.5"
          ry="35"
          fill="#feadab"
          stroke="none"
        />

        <g>
          <path
            fill="#ffb940"
            strokeWidth="15"
            d="M480 408
            C429 418 389 430 316 423
            C270 418 235 424 230 449
            C220 488 296 522 403 534
            C482 543 560 537 579 505
            C594 478 570 440 546 427
            C520 411 504 400 480 408Z"
          />
          <g
            className="phone-duck-mouth"
            data-active={isQuacking || undefined}
            data-quacks={quackCount || undefined}
          >
            <path
              fill="#4d1708"
              stroke="none"
              d="M357 485
              C392 490 449 490 495 486
              C482 506 452 522 423 522
              C394 523 369 509 357 485Z"
            />
            <path
              fill="#ee7e75"
              stroke="none"
              d="M382 503
              C397 492 437 501 473 491
              C457 512 411 521 382 503Z"
            />
          </g>
          <path
            fill="none"
            strokeWidth="11"
            d="M322 478C366 489 437 491 506 486"
          />
        </g>

        <g>
          <g fill="#370e05" stroke="none">
            <circle cx="453" cy="391" r="15.5" />
            <circle cx="543" cy="402" r="16" />
          </g>
          <g fill="none" stroke="#542407" strokeWidth="10">
            <path d="M419 355L464 358Q483 359 483 376L482 398Q481 407 469 411L416 417Q397 419 397 401V375Q397 353 419 355Z" />
            <path d="M531 365L589 369Q606 370 607 387L606 414Q606 435 588 433L531 430Q513 429 513 412L515 382Q516 365 531 365Z" />
            <path d="M484 388Q498 383 514 390M608 402L700 412M397 377L389 377" />
          </g>
        </g>

        <g>
          <path
            fill="#405766"
            strokeWidth="12"
            d="M753 420L817 443
            C829 447 834 455 829 469L772 620
            C768 632 758 637 746 633L687 613
            C674 608 669 602 674 589L730 435
            C734 423 743 417 753 420Z"
          />
          <circle cx="760" cy="452" r="10.5" fill="#adb2b8" strokeWidth="6" />
        </g>

        <path
          fill="#fff3db"
          strokeWidth="14"
          d="M861 758
          C847 786 785 781 757 745
          C749 736 741 727 741 714
          C716 717 697 700 698 681
          C698 671 703 661 718 654
          C699 653 685 639 686 623
          C687 607 699 595 724 590
          C704 580 702 564 714 549
          C727 532 748 528 770 532
          C813 539 839 580 856 627
          C871 669 879 724 861 758Z"
        />
      </g>

      <text
        aria-hidden="true"
        className="phone-duck-quack"
        data-active={isQuacking || undefined}
        data-stacked={hasQuackStack || undefined}
        x={hasQuackStack ? 68 : 264}
        y="457"
        textAnchor={hasQuackStack ? "start" : "end"}
        fill="#4d1708"
        fontFamily="Nunito, system-ui, sans-serif"
        fontSize={hasQuackStack ? 44 : 56}
        fontWeight="900"
      >
        {hasQuackStack
          ? Array.from({ length: quackCount }, (_, index) => (
              <tspan
                key={index}
                className="phone-duck-quack-line"
                x="68"
                y={447 - (quackCount - index - 1) * 49}
              >
                {stackedQuackText}
              </tspan>
            ))
          : quackText}
      </text>
    </svg>
  );
}

import * as React from "react";

export type SleepingDuckProps = Omit<React.SVGProps<SVGSVGElement>, "title"> & {
  title?: string;
};

const animationStyles = `
  .sleeping-duck-breath {
    transform-box: view-box;
    transform-origin: 620px 1042px;
    animation: sleeping-duck-breathe 4.4s ease-in-out infinite;
  }

  .sleeping-duck-z {
    opacity: 0;
    animation: sleeping-duck-drift 4.4s linear infinite both;
  }

  .sleeping-duck-z:nth-child(2) { animation-delay: .54s; }
  .sleeping-duck-z:nth-child(3) { animation-delay: 1.08s; }

  @keyframes sleeping-duck-breathe {
    0%, 100% { transform: scale(1); }
    43% { transform: scale(1.012, 1.009); }
  }

  @keyframes sleeping-duck-drift {
    0% { opacity: 0; transform: translate(0, 0) scale(.45); }
    10% { opacity: .9; transform: translate(-31px, -39px) scale(.76); }
    29% { opacity: .86; transform: translate(-79px, -112px) scale(1.15); }
    47%, 100% { opacity: 0; transform: translate(-116px, -182px) scale(1.45); }
  }

  @media (prefers-reduced-motion: reduce) {
    .sleeping-duck-breath, .sleeping-duck-z { animation: none; }
    .sleeping-duck-z:nth-child(1) { opacity: .9; transform: translate(-28px, -34px) scale(.67); }
    .sleeping-duck-z:nth-child(2) { opacity: .8; transform: translate(-62px, -79px) scale(.9); }
    .sleeping-duck-z:nth-child(3) { opacity: .7; transform: translate(-92px, -131px) scale(1.2); }
  }
`;

export default function SleepingDuck({
  title = "Duck dozing on his feet",
  width = "100%",
  height = "auto",
  ...svgProps
}: SleepingDuckProps) {
  const instanceId = React.useId();
  const titleId = `${instanceId}-title`;
  const outlineId = `${instanceId}-outline`;
  const letterId = `${instanceId}-letter-z`;
  const clipId = `${instanceId}-clip`;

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
        <path id={letterId} d="M-17 -16H17L-17 16H17" />
        <clipPath id={clipId}>
          <use href={`#${outlineId}`} />
        </clipPath>
      </defs>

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
        className="sleeping-duck-breath"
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
              C808 796 739 805 654 841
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

        <g>
          <path
            fill="#fff3db"
            stroke="none"
            d="M685 730
            C719 688 793 691 850 731
            C890 759 917 793 903 858
            C894 904 863 941 835 913
            C804 935 769 907 762 867
            C744 911 693 892 704 835
            C684 859 657 845 649 811
            C641 782 657 744 685 730Z"
          />
          <path
            fill="none"
            strokeWidth="14"
            d="M685 730
            C657 744 641 782 649 811
            C657 845 684 859 704 835
            C693 892 744 911 762 867
            C769 907 804 935 835 913
            C863 941 894 904 903 858
            C917 793 890 759 850 731"
          />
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
          <path
            fill="none"
            strokeWidth="11"
            d="M321 477C379 490 449 491 527 484"
          />
        </g>

        <g>
          <path
            fill="none"
            stroke="#542407"
            strokeWidth="9"
            d="M420 389C430 406 453 409 469 393M533 398C545 417 569 419 588 401"
          />
          <g fill="none" stroke="#542407" strokeWidth="10">
            <path d="M419 355L464 358Q483 359 483 376L482 398Q481 407 469 411L416 417Q397 419 397 401V375Q397 353 419 355Z" />
            <path d="M531 365L589 369Q606 370 607 387L606 414Q606 435 588 433L531 430Q513 429 513 412L515 382Q516 365 531 365Z" />
            <path d="M484 388Q498 383 514 390M608 402L700 412M397 377L389 377" />
          </g>
        </g>
      </g>

      <g
        transform="translate(231 441)"
        fill="none"
        stroke="#643a3f"
        strokeWidth="7.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <g className="sleeping-duck-z">
          <use href={`#${letterId}`} />
        </g>
        <g className="sleeping-duck-z">
          <use href={`#${letterId}`} />
        </g>
        <g className="sleeping-duck-z">
          <use href={`#${letterId}`} />
        </g>
      </g>
    </svg>
  );
}
